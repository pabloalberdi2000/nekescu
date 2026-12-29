import { accrueByYear } from '@/lib/loans/schedule';

export interface AllocationLoan {
  id: string;
  principal: number;
  annualRate: number;
  startDate: string;
  prepayments: { date: string; amount: number }[];
  // Importe ya pagado por este préstamo para el año de devengo indicado.
  paidForYear: number;
}

export interface Allocation {
  loanId: string;
  amount: number; // en euros, 2 decimales
}

const toCents = (value: number) => Math.round(value * 100);

// Reparte un importe de intereses de un año entre los préstamos de un prestamista.
// Cada préstamo recibe como máximo su interés devengado en ese año menos lo ya pagado.
// Se rellena en orden de formalización (más antiguo primero) hasta agotar el importe.
export function allocateInterest(
  loans: AllocationLoan[],
  year: number,
  amount: number,
): { allocations: Allocation[]; unallocated: number } {
  const yearEnd = `${year}-12-31`;
  const ordered = [...loans].sort((a, b) => a.startDate.localeCompare(b.startDate));

  let remaining = toCents(amount);
  const allocations: Allocation[] = [];

  for (const loan of ordered) {
    if (remaining <= 0) break;
    const year_ = accrueByYear(
      loan.principal,
      loan.annualRate,
      loan.startDate,
      loan.prepayments,
      yearEnd,
    ).find((y) => y.year === year);
    const accruedCents = toCents(year_?.interest ?? 0);
    const openCents = accruedCents - toCents(loan.paidForYear);
    if (openCents <= 0) continue;

    const takeCents = Math.min(openCents, remaining);
    allocations.push({ loanId: loan.id, amount: takeCents / 100 });
    remaining -= takeCents;
  }

  return { allocations, unallocated: remaining / 100 };
}
