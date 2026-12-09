import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { contacts } from '@/lib/db/schema';
import { contactSchema } from '@/lib/validations/contact';
import { eq, and } from 'drizzle-orm';

// GET /api/contacts - Listar contactos
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const type = searchParams.get('type'); // 'tenant' | 'supplier' | 'customer'
    const companyId = searchParams.get('companyId');

    if (!companyId) {
      return NextResponse.json(
        { error: 'companyId es requerido' },
        { status: 400 }
      );
    }

    // Construir filtros
    const filters = [eq(contacts.companyId, companyId)];
    if (type) {
      filters.push(eq(contacts.type, type));
    }

    const result = await db
      .select()
      .from(contacts)
      .where(and(...filters));

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error fetching contacts:', error);
    return NextResponse.json(
      { error: 'Error al obtener contactos' },
      { status: 500 }
    );
  }
}

// POST /api/contacts - Crear contacto
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Validar datos
    const validatedData = contactSchema.parse(body);

    // Asegurar que tenga companyId
    if (!body.companyId) {
      return NextResponse.json(
        { error: 'companyId es requerido' },
        { status: 400 }
      );
    }

    // Insertar en la base de datos
    const [newContact] = await db
      .insert(contacts)
      .values({ ...validatedData, companyId: body.companyId } as any)
      .returning();

    return NextResponse.json(newContact, { status: 201 });
  } catch (error) {
    console.error('Error creating contact:', error);

    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json(
        { error: 'Datos inválidos', details: error },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: 'Error al crear contacto' },
      { status: 500 }
    );
  }
}
