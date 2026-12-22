import { NextRequest, NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { db } from '@/lib/db';
import { companies, contacts } from '@/lib/db/schema';
import { extractIssuedInvoice } from '@/lib/ai/extract-invoice';

const MAX_BYTES = 10 * 1024 * 1024;

// POST /api/invoices/extract: lee un PDF de factura emitida y devuelve los campos para rellenar el formulario.
// No guarda nada; el usuario revisa y guarda desde el formulario.
export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File) || file.type !== 'application/pdf') {
      return NextResponse.json({ error: 'Sube un PDF' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'El PDF supera los 10 MB' }, { status: 400 });
    }

    const companyId = process.env.DEFAULT_COMPANY_ID!;
    const [company] = await db.select().from(companies).where(eq(companies.id, companyId));
    if (!company) return NextResponse.json({ error: 'Empresa no encontrada' }, { status: 500 });

    const data = await extractIssuedInvoice(Buffer.from(await file.arrayBuffer()), company.nif);
    if (!data.isInvoice) {
      return NextResponse.json({ error: 'El PDF no parece una factura' }, { status: 422 });
    }

    // Una factura emitida tiene como emisor a nuestra empresa. Si el emisor es otro, es recibida.
    const issuerNif = data.issuerNif?.replace(/[\s-]/g, '').toUpperCase();
    const ourNif = company.nif.replace(/[\s-]/g, '').toUpperCase();
    if (issuerNif && issuerNif !== ourNif) {
      return NextResponse.json(
        { error: 'Esta factura es recibida (el emisor no es nuestra empresa). Usa el alta de recibidas.' },
        { status: 422 }
      );
    }

    // El receptor es el inquilino: se busca por NIF entre los contactos de la empresa.
    let contactId: string | null = null;
    let propertyId: string | null = null;
    if (data.receiverNif) {
      const nif = data.receiverNif.replace(/[\s-]/g, '').toUpperCase();
      const [match] = await db
        .select({ id: contacts.id, propertyId: contacts.propertyId })
        .from(contacts)
        .where(and(eq(contacts.companyId, companyId), eq(contacts.nif, nif)));
      contactId = match?.id ?? null;
      propertyId = match?.propertyId ?? null;
    }

    return NextResponse.json({
      series: data.series,
      invoiceNumber: data.invoiceNumber,
      issueDate: data.operationDate || data.issueDate,
      dueDate: data.dueDate,
      concept: data.concept,
      subtotal: data.subtotal,
      vatRate: data.vatRate,
      vatAmount: data.vatAmount,
      irpfRate: data.irpfRate,
      irpfAmount: data.irpfAmount,
      total: data.total,
      contactId,
      propertyId,
      receiverName: data.receiverName,
      receiverNif: data.receiverNif,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[invoices/extract] Error:', message);
    const overloaded = /\b503\b/.test(message);
    return NextResponse.json(
      {
        error: overloaded
          ? 'La IA está saturada en este momento. Inténtalo de nuevo o rellénalo a mano.'
          : `No se pudo leer el PDF: ${message.slice(0, 160)}`,
      },
      { status: 500 }
    );
  }
}
