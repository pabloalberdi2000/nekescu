import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { loanPrepayments } from '@/lib/db/schema';
import { rebuildLoanSchedule } from '@/lib/loans/rebuild';

// DELETE /api/loans/[id]/prepayments/[pid] - Borra una amortización anticipada y recalcula el cuadro.
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  try {
    const deleted = await db
      .delete(loanPrepayments)
      .where(and(eq(loanPrepayments.id, pid), eq(loanPrepayments.loanId, id)))
      .returning({ id: loanPrepayments.id });
    if (deleted.length === 0) return NextResponse.json({ error: 'Amortización no encontrada' }, { status: 404 });

    const installments = await rebuildLoanSchedule(id);
    return NextResponse.json({ ok: true, installments });
  } catch (error) {
    console.error('Error deleting loan prepayment:', error);
    return NextResponse.json({ error: 'Error al borrar la amortización' }, { status: 500 });
  }
}
