import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { contacts } from '@/lib/db/schema';
import { contactSchema } from '@/lib/validations/contact';
import { eq } from 'drizzle-orm';

// GET /api/contacts/[id] - Obtener contacto por ID
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const [contact] = await db
      .select()
      .from(contacts)
      .where(eq(contacts.id, (await params).id));

    if (!contact) {
      return NextResponse.json(
        { error: 'Contacto no encontrado' },
        { status: 404 }
      );
    }

    return NextResponse.json(contact);
  } catch (error) {
    console.error('Error fetching contact:', error);
    return NextResponse.json(
      { error: 'Error al obtener contacto' },
      { status: 500 }
    );
  }
}

// PUT /api/contacts/[id] - Actualizar contacto
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await request.json();

    // Validar datos
    const validatedData = contactSchema.parse(body);

    // Actualizar en la base de datos
    const [updatedContact] = await db
      .update(contacts)
      .set({ ...validatedData as any, updatedAt: new Date() })
      .where(eq(contacts.id, (await params).id))
      .returning();

    if (!updatedContact) {
      return NextResponse.json(
        { error: 'Contacto no encontrado' },
        { status: 404 }
      );
    }

    return NextResponse.json(updatedContact);
  } catch (error) {
    console.error('Error updating contact:', error);

    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json(
        { error: 'Datos inválidos', details: error },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: 'Error al actualizar contacto' },
      { status: 500 }
    );
  }
}

// DELETE /api/contacts/[id] - Eliminar contacto
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const [deletedContact] = await db
      .delete(contacts)
      .where(eq(contacts.id, (await params).id))
      .returning();

    if (!deletedContact) {
      return NextResponse.json(
        { error: 'Contacto no encontrado' },
        { status: 404 }
      );
    }

    return NextResponse.json({ message: 'Contacto eliminado correctamente' });
  } catch (error) {
    console.error('Error deleting contact:', error);
    const code = (error as { code?: string; cause?: { code?: string } })?.code ?? (error as { cause?: { code?: string } })?.cause?.code;
    if (code === '23503') {
      return NextResponse.json(
        { error: 'No se puede eliminar: el contacto tiene facturas asociadas' },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: 'Error al eliminar contacto' },
      { status: 500 }
    );
  }
}
