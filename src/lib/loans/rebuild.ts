import { asc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { loanInstallments, loanPrepayments, loans } from '@/lib/db/schema';
import { buildSchedule, ScheduleRow, Prepayment } from '@/lib/loans/schedule';

// Recalcula y guarda el cuadro de un préstamo a partir de sus datos, su cuadro del contrato
// (si lo tiene) y sus amortizaciones anticipadas. Se llama al crear el préstamo y al cambiar amortizaciones.
export async function rebuildLoanSchedule(loanId: string) {
  const [loan] = await db.select().from(loans).where(eq(loans.id, loanId));
  if (!loan) throw new Error(`Préstamo ${loanId} no encontrado`);

  const prepayments = await db
    .select()
    .from(loanPrepayments)
    .where(eq(loanPrepayments.loanId, loanId))
    .orderBy(asc(loanPrepayments.prepaymentDate));

  const contractRows = (loan.contractSchedule as ScheduleRow[] | null) ?? null;
  const { rows } = buildSchedule(
    {
      principal: Number(loan.principal),
      annualRate: Number(loan.annualRate),
      startDate: loan.startDate,
      termMonths: loan.termMonths,
      paymentDay: loan.paymentDay,
      installmentAmount: loan.installmentAmount === null ? null : Number(loan.installmentAmount),
    },
    prepayments.map((p): Prepayment => ({ date: p.prepaymentDate, amount: Number(p.amount), mode: p.mode as Prepayment['mode'] })),
    contractRows
  );

  await db.transaction(async (tx) => {
    await tx.delete(loanInstallments).where(eq(loanInstallments.loanId, loanId));
    if (rows.length === 0) return;
    await tx.insert(loanInstallments).values(
      rows.map((row) => ({
        loanId,
        installmentDate: row.date,
        amount: row.amount.toFixed(2),
        principal: row.principal.toFixed(2),
        interest: row.interest.toFixed(2),
        pendingPrincipal: row.pendingPrincipal.toFixed(2),
        source: row.source,
      }))
    );
  });

  return rows.length;
}
