import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { loanPrepayments, loans } from '@/lib/db/schema';
import { rebuildLoanSchedule } from '@/lib/loans/rebuild';

// POST /api/loans/[id]/prepayments - Registra una amortización anticipada y recalcula el cuadro.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const body = await request.json();
    const date = String(body.date ?? '');
    const amount = Number(body.amount);
    const mode = String(body.mode ?? 'reduce_term');

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: 'Fecha no válida' }, { status: 400 });
    if (!(amount > 0)) return NextResponse.json({ error: 'El importe debe ser mayor que 0' }, { status: 400 });
    if (mode !== 'reduce_term' && mode !== 'reduce_installment') {
      return NextResponse.json({ error: 'Elige si se reduce el plazo o la cuota' }, { status: 400 });
    }

    const [loan] = await db.select({ id: loans.id }).from(loans).where(eq(loans.id, id));
    if (!loan) return NextResponse.json({ error: 'Préstamo no encontrado' }, { status: 404 });

    const [created] = await db
      .insert(loanPrepayments)
      .values({ loanId: id, prepaymentDate: date, amount: amount.toFixed(2), mode })
      .returning();

    const installments = await rebuildLoanSchedule(id);
    return NextResponse.json({ ...created, installments }, { status: 201 });
  } catch (error) {
    console.error('Error creating loan prepayment:', error);
    return NextResponse.json({ error: 'Error al registrar la amortización' }, { status: 500 });
  }
}
