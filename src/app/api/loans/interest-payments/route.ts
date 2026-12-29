import { NextRequest, NextResponse } from 'next/server';
import { eq, inArray } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankTransactions, loanInterestPayments, loanPrepayments, loans } from '@/lib/db/schema';
import { allocateInterest, type AllocationLoan } from '@/lib/loans/allocate-interest';
import { lenderKey } from '@/lib/loans/lender-key';

const toCents = (value: number | string) => Math.round(Number(value) * 100);

// POST /api/loans/interest-payments - Asigna un cargo bancario de intereses a un prestamista.
// Body: { transactionId, lender, interestYear?, amount? }
// El importe (por defecto el pendiente del movimiento) se reparte entre los préstamos de ese
// prestamista según los intereses devengados en interestYear que todavía no estén pagados.
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const transactionId = String(body.transactionId ?? '');
    const lender = lenderKey(body.lender ?? '');
    if (!transactionId) return NextResponse.json({ error: 'Falta el movimiento' }, { status: 400 });
    if (!lender) return NextResponse.json({ error: 'Falta el prestamista' }, { status: 400 });

    const [movement] = await db.select().from(bankTransactions).where(eq(bankTransactions.id, transactionId));
    if (!movement) return NextResponse.json({ error: 'Movimiento no encontrado' }, { status: 404 });
    if (movement.type !== 'debit') return NextResponse.json({ error: 'Solo se asignan cargos' }, { status: 400 });

    const paymentDate = movement.transactionDate.toISOString().slice(0, 10);
    const interestYear =
      body.interestYear === undefined || body.interestYear === null || body.interestYear === ''
        ? Number(paymentDate.slice(0, 4))
        : Number(body.interestYear);
    if (!Number.isInteger(interestYear) || interestYear < 2000 || interestYear > 2100) {
      return NextResponse.json({ error: 'Año de intereses no válido' }, { status: 400 });
    }

    // Lo ya repartido de este movimiento no puede superar su importe.
    const existing = await db
      .select({ amount: loanInterestPayments.amount })
      .from(loanInterestPayments)
      .where(eq(loanInterestPayments.bankTransactionId, transactionId));
    const assignedCents = existing.reduce((sum, row) => sum + toCents(row.amount), 0);
    const remainingCents = toCents(movement.amount) - assignedCents;
    if (remainingCents <= 0) return NextResponse.json({ error: 'Este movimiento ya está asignado' }, { status: 409 });

    const amountCents =
      body.amount === undefined || body.amount === null || body.amount === '' ? remainingCents : toCents(body.amount);
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      return NextResponse.json({ error: 'El importe debe ser mayor que 0' }, { status: 400 });
    }
    if (amountCents > remainingCents) {
      return NextResponse.json(
        { error: `Solo queda ${(remainingCents / 100).toFixed(2)} € sin asignar en este movimiento` },
        { status: 400 },
      );
    }

    // Préstamos del mismo prestamista (de la empresa por defecto, igual que la página).
    const companyLoans = await db.select().from(loans).where(eq(loans.companyId, process.env.DEFAULT_COMPANY_ID!));
    const lenderLoans = companyLoans.filter((l) => lenderKey(l.lender) === lender);
    if (lenderLoans.length === 0) {
      return NextResponse.json({ error: 'No hay préstamos de ese prestamista' }, { status: 404 });
    }
    const ids = lenderLoans.map((l) => l.id);

    const prepayments = await db.select().from(loanPrepayments).where(inArray(loanPrepayments.loanId, ids));
    const payments = await db.select().from(loanInterestPayments).where(inArray(loanInterestPayments.loanId, ids));

    const allocationLoans: AllocationLoan[] = lenderLoans.map((loan) => ({
      id: loan.id,
      principal: Number(loan.principal),
      annualRate: Number(loan.annualRate),
      startDate: loan.startDate,
      prepayments: prepayments
        .filter((p) => p.loanId === loan.id)
        .map((p) => ({ date: p.prepaymentDate, amount: Number(p.amount) })),
      paidForYear: payments
        .filter((p) => p.loanId === loan.id && (p.interestYear ?? Number(p.paymentDate.slice(0, 4))) === interestYear)
        .reduce((sum, p) => sum + Number(p.amount), 0),
    }));

    const { allocations, unallocated } = allocateInterest(allocationLoans, interestYear, amountCents / 100);
    if (allocations.length === 0) {
      return NextResponse.json(
        { error: `No hay intereses de ${interestYear} pendientes de pagar para ese prestamista` },
        { status: 400 },
      );
    }
    if (unallocated > 0.005) {
      return NextResponse.json(
        {
          error: `El importe supera los intereses de ${interestYear} pendientes del prestamista (sobran ${unallocated.toFixed(2)} €)`,
        },
        { status: 400 },
      );
    }

    const created = await db
      .insert(loanInterestPayments)
      .values(
        allocations.map((a) => ({
          loanId: a.loanId,
          bankTransactionId: transactionId,
          paymentDate,
          amount: a.amount.toFixed(2),
          interestYear,
        })),
      )
      .returning();

    return NextResponse.json({ allocations: created }, { status: 201 });
  } catch (error) {
    console.error('Error assigning interest payment:', error);
    return NextResponse.json({ error: 'Error al asignar el pago de intereses' }, { status: 500 });
  }
}
