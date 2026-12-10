import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankTransactions } from '@/lib/db/schema';

const bodySchema = z.object({ value: z.boolean() });

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const { value } = bodySchema.parse(await request.json());

    const [updated] = await db
      .update(bankTransactions)
      .set({ invoiceNotRequired: value, updatedAt: new Date() })
      .where(eq(bankTransactions.id, id))
      .returning({ id: bankTransactions.id });

    if (!updated) {
      return NextResponse.json({ error: 'Movimiento no encontrado' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Valor no válido' }, { status: 400 });
    }
    console.error('Error updating invoice-not-required flag:', error);
    return NextResponse.json({ error: 'Error al actualizar el movimiento' }, { status: 500 });
  }
}
