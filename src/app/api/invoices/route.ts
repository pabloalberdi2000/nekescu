import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { invoices } from '@/lib/db/schema';
import { invoiceSchema } from '@/lib/validations/invoice';
import { eq, and, desc } from 'drizzle-orm';

// GET /api/invoices - Listar facturas
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const type = searchParams.get('type'); // 'issued' | 'received'
    const companyId = searchParams.get('companyId');

    if (!companyId) {
      return NextResponse.json(
        { error: 'companyId es requerido' },
        { status: 400 }
      );
    }

    // Construir filtros
    const filters = [eq(invoices.companyId, companyId)];
    if (type) {
      filters.push(eq(invoices.type, type as 'issued' | 'received'));
    }

    const result = await db
      .select()
      .from(invoices)
      .where(and(...filters))
      .orderBy(desc(invoices.issueDate));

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

    if (!body.companyId) {
      return NextResponse.json(
        { error: 'companyId es requerido' },
        { status: 400 }
      );
    }

    const validatedData = invoiceSchema.parse(body);

    const [newInvoice] = await db
      .insert(invoices)
      .values({ ...validatedData, companyId: body.companyId } as any)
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
