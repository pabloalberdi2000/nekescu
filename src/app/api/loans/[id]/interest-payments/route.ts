import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankTransactions, loanInterestPayments, loans } from '@/lib/db/schema';

// POST /api/loans/[id]/interest-payments - Asigna un movimiento bancario de intereses al préstamo.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const body = await request.json();
    const transactionId = String(body.transactionId ?? '');
    if (!transactionId) return NextResponse.json({ error: 'Falta el movimiento' }, { status: 400 });

    const [loan] = await db.select({ id: loans.id }).from(loans).where(eq(loans.id, id));
    if (!loan) return NextResponse.json({ error: 'Préstamo no encontrado' }, { status: 404 });

    const [movement] = await db.select().from(bankTransactions).where(eq(bankTransactions.id, transactionId));
    if (!movement) return NextResponse.json({ error: 'Movimiento no encontrado' }, { status: 404 });
    if (movement.type !== 'debit') return NextResponse.json({ error: 'Solo se asignan cargos' }, { status: 400 });

    const [created] = await db
      .insert(loanInterestPayments)
      .values({
        loanId: id,
        bankTransactionId: transactionId,
        paymentDate: movement.transactionDate.toISOString().slice(0, 10),
        amount: movement.amount,
      })
      .onConflictDoNothing({ target: loanInterestPayments.bankTransactionId })
      .returning();

    if (!created) return NextResponse.json({ error: 'Ese movimiento ya está asignado a un préstamo' }, { status: 409 });
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error('Error assigning interest payment:', error);
    return NextResponse.json({ error: 'Error al asignar el pago de intereses' }, { status: 500 });
  }
}
