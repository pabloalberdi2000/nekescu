import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { loanInterestPayments } from '@/lib/db/schema';

// DELETE /api/loans/[id]/interest-payments/[pid] - Quita la asignación (el movimiento bancario no se toca).
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  try {
    const deleted = await db
      .delete(loanInterestPayments)
      .where(and(eq(loanInterestPayments.id, pid), eq(loanInterestPayments.loanId, id)))
      .returning({ id: loanInterestPayments.id });
    if (deleted.length === 0) return NextResponse.json({ error: 'Pago no encontrado' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error removing interest payment:', error);
    return NextResponse.json({ error: 'Error al quitar el pago' }, { status: 500 });
  }
}
