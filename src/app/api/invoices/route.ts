import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { bankTransactions, invoices, reconciliations } from '@/lib/db/schema';
import { invoiceSchema } from '@/lib/validations/invoice';
import { eq, and, desc } from 'drizzle-orm';

// GET /api/invoices - Listar facturas
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const type = searchParams.get('type'); // 'issued' | 'received'
    const companyId = process.env.DEFAULT_COMPANY_ID!;

    // Construir filtros
    const filters = [eq(invoices.companyId, companyId)];
    if (type) {
      filters.push(eq(invoices.type, type as 'issued' | 'received'));
    }

    // Cada factura con su movimiento vinculado (si lo tiene), igual que en recibidas.
    const rows = await db
      .select({
        invoice: invoices,
        movementDate: bankTransactions.transactionDate,
        movementAmount: bankTransactions.amount,
        movementType: bankTransactions.type,
      })
      .from(invoices)
      .leftJoin(reconciliations, eq(reconciliations.invoiceId, invoices.id))
      .leftJoin(bankTransactions, eq(bankTransactions.id, reconciliations.transactionId))
      .where(and(...filters))
      .orderBy(desc(invoices.issueDate));

    const result = rows.map((row) => ({
      ...row.invoice,
      movementDate: row.movementDate ? row.movementDate.toISOString() : null,
      movementAmount: row.movementAmount
        ? Number(row.movementAmount) * (row.movementType === 'credit' ? 1 : -1)
        : null,
    }));

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error fetching invoices:', error);
    return NextResponse.json(
      { error: 'Error al obtener facturas' },
      { status: 500 }
    );
  }
}

// POST /api/invoices - Crear factura
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validatedData = invoiceSchema.parse(body);

    const [newInvoice] = await db
      .insert(invoices)
      .values({ ...validatedData, companyId: process.env.DEFAULT_COMPANY_ID! } as any)
      .returning();

    return NextResponse.json(newInvoice, { status: 201 });
  } catch (error) {
    console.error('Error creating invoice:', error);

    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json(
        { error: 'Datos inválidos', details: error },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: 'Error al crear factura' },
      { status: 500 }
    );
  }
}
