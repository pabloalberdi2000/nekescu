import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankTransactions, loanInterestPayments, loans } from '@/lib/db/schema';

const toCents = (value: number | string) => Math.round(Number(value) * 100);

// POST /api/loans/[id]/interest-payments - Asigna (total o parcialmente) un cargo bancario de intereses al préstamo.
// Body: { transactionId, amount?, interestYear? }. Por defecto asigna el importe completo y el año del pago.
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

    const paymentDate = movement.transactionDate.toISOString().slice(0, 10);
    const amountCents = body.amount === undefined || body.amount === null || body.amount === ''
      ? toCents(movement.amount)
      : toCents(body.amount);
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      return NextResponse.json({ error: 'El importe debe ser mayor que 0' }, { status: 400 });
    }

    const interestYear = body.interestYear === undefined || body.interestYear === null || body.interestYear === ''
      ? Number(paymentDate.slice(0, 4))
      : Number(body.interestYear);
    if (!Number.isInteger(interestYear) || interestYear < 2000 || interestYear > 2100) {
      return NextResponse.json({ error: 'Año de intereses no válido' }, { status: 400 });
    }

    // Lo ya asignado de este movimiento (a cualquier préstamo) no puede superar su importe.
    const existing = await db
      .select({ amount: loanInterestPayments.amount })
      .from(loanInterestPayments)
      .where(eq(loanInterestPayments.bankTransactionId, transactionId));
    const assignedCents = existing.reduce((sum, row) => sum + toCents(row.amount), 0);
    const remainingCents = toCents(movement.amount) - assignedCents;
    if (amountCents > remainingCents) {
      return NextResponse.json(
        { error: `Solo queda ${(remainingCents / 100).toFixed(2)} € sin asignar en este movimiento` },
        { status: 400 },
      );
    }

    const [created] = await db
      .insert(loanInterestPayments)
      .values({
        loanId: id,
        bankTransactionId: transactionId,
        paymentDate,
        amount: (amountCents / 100).toFixed(2),
        interestYear,
      })
      .returning();

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error('Error assigning interest payment:', error);
    return NextResponse.json({ error: 'Error al asignar el pago de intereses' }, { status: 500 });
  }
}
