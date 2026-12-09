import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankTransactions } from '@/lib/db/schema';

const noteSchema = z.object({ note: z.string().trim().max(500, 'La nota no puede superar 500 caracteres') });

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const { note } = noteSchema.parse(await request.json());

    const [updated] = await db
      .update(bankTransactions)
      .set({ notes: note || null, updatedAt: new Date() })
      .where(eq(bankTransactions.id, id))
      .returning({ id: bankTransactions.id });

    if (!updated) {
      return NextResponse.json({ error: 'Movimiento no encontrado' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 400 });
    }
    console.error('Error saving transaction note:', error);
    return NextResponse.json({ error: 'Error al guardar la nota' }, { status: 500 });
  }
}
