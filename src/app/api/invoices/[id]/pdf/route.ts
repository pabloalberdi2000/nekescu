import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { invoices } from '@/lib/db/schema';
import { createInvoicePdfUrl, uploadInvoicePdf } from '@/lib/storage/invoices';

const MAX_PDF_BYTES = 10 * 1024 * 1024;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const form = await request.formData();
    const file = form.get('file');

    if (!(file instanceof File) || file.type !== 'application/pdf') {
      return NextResponse.json({ error: 'Sube un fichero PDF' }, { status: 400 });
    }
    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json({ error: 'El PDF supera los 10 MB' }, { status: 400 });
    }

    const [invoice] = await db.select().from(invoices).where(eq(invoices.id, id));
    if (!invoice) {
      return NextResponse.json({ error: 'Factura no encontrada' }, { status: 404 });
    }

    const pdfPath = await uploadInvoicePdf(invoice.companyId, id, Buffer.from(await file.arrayBuffer()));

    await db.update(invoices).set({ pdfPath, updatedAt: new Date() }).where(eq(invoices.id, id));

    return NextResponse.json({ pdfPath });
  } catch (error) {
    console.error('Error uploading invoice PDF:', error);
    return NextResponse.json({ error: 'Error al subir el PDF' }, { status: 500 });
  }
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const [invoice] = await db.select().from(invoices).where(eq(invoices.id, id));
    if (!invoice?.pdfPath) {
      return NextResponse.json({ error: 'La factura no tiene PDF' }, { status: 404 });
    }

    const url = await createInvoicePdfUrl(invoice.pdfPath);
    return NextResponse.redirect(url);
  } catch (error) {
    console.error('Error reading invoice PDF:', error);
    return NextResponse.json({ error: 'Error al abrir el PDF' }, { status: 500 });
  }
}
