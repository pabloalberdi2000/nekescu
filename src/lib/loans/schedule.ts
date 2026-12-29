// Cuadro de amortización de un préstamo, con amortizaciones anticipadas.
// - Antes de la primera amortización anticipada, las cuotas son las del contrato (si lo trae)
//   o las calculadas con cuota constante (método francés).
// - Una amortización anticipada se aplica después de la última cuota con fecha anterior a ella
//   (así los intereses de esa cuota no cambian y el saldo a 31/12 ya la refleja).
//   - reduce_term: se mantiene la cuota y se pagan menos cuotas.
//   - reduce_installment: se mantiene el plazo y la cuota baja.
// Con tipo variable el cuadro es una estimación con el tipo del contrato.

export interface ScheduleRow {
  date: string;
  amount: number;
  principal: number;
  interest: number;
  pendingPrincipal: number;
}

export interface LoanTerms {
  principal: number;
  annualRate: number;
  startDate: string;
  termMonths: number;
  paymentDay: number | null;
  installmentAmount: number | null;
}

export type PrepaymentMode = 'reduce_term' | 'reduce_installment';

export interface Prepayment {
  date: string;
  amount: number;
  mode: PrepaymentMode;
}

export interface AppliedPrepayment {
  date: string;
  amount: number;
}

export interface BuiltSchedule {
  rows: Array<ScheduleRow & { source: 'contract' | 'calculated' }>;
  applied: AppliedPrepayment[];
}

const round = (value: number) => Math.round(value * 100) / 100;

// Fecha de la cuota número `monthsAfter` (1 = primera), en el día de pago indicado.
export function paymentDate(startDate: string, monthsAfter: number, paymentDay: number | null) {
  const [y, m, d] = startDate.split('-').map(Number);
  const day = paymentDay ?? d;
  const target = new Date(Date.UTC(y, m - 1 + monthsAfter, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

// Cuota constante para un capital pendiente y un número de cuotas restantes.
function annuityFor(pending: number, rate: number, months: number) {
  if (months <= 0) return pending;
  if (rate === 0) return pending / months;
  return (pending * rate) / (1 - Math.pow(1 + rate, -months));
}

export function buildSchedule(
  terms: LoanTerms,
  prepayments: Prepayment[] = [],
  contractRows: ScheduleRow[] | null = null
): BuiltSchedule {
  const n = terms.termMonths;
  const r = terms.annualRate / 1200;
  let annuity = terms.installmentAmount ?? annuityFor(terms.principal, r, n);
  let pending = terms.principal;
  let prepaidYet = false;
  const sorted = [...prepayments].sort((a, b) => a.date.localeCompare(b.date));
  const applied: AppliedPrepayment[] = [];
  const rows: BuiltSchedule['rows'] = [];
  let next = 0;

  // Aplica las amortizaciones anticipadas con fecha anterior a `before`.
  const applyUntil = (before: string) => {
    while (next < sorted.length && sorted[next].date < before) {
      const event = sorted[next];
      next++;
      if (pending <= 0.005) continue;
      const amount = Math.min(round(event.amount), pending);
      pending = round(pending - amount);
      prepaidYet = true;
      applied.push({ date: event.date, amount });
      if (event.mode === 'reduce_installment') {
        // Cuotas restantes: el plazo original menos las ya pagadas.
        const paidSoFar = rows.length;
        annuity = round(annuityFor(pending, r, n - paidSoFar));
      }
      if (rows.length > 0) rows[rows.length - 1].pendingPrincipal = pending;
    }
  };

  applyUntil(paymentDate(terms.startDate, 1, terms.paymentDay));

  for (let k = 1; pending > 0.005 && k <= 2000; k++) {
    const date = paymentDate(terms.startDate, k, terms.paymentDay);
    const fromContract = !prepaidYet && contractRows !== null && k <= contractRows.length ? contractRows[k - 1] : null;

    let row: BuiltSchedule['rows'][number];
    if (fromContract) {
      pending = fromContract.pendingPrincipal;
      row = { ...fromContract, date, source: 'contract' };
    } else {
      const interest = round(pending * r);
      const principal = k >= n ? pending : Math.max(0, Math.min(pending, round(annuity - interest)));
      pending = round(pending - principal);
      row = {
        date,
        amount: round(principal + interest),
        principal: round(principal),
        interest,
        pendingPrincipal: pending,
        source: 'calculated',
      };
    }
    rows.push(row);

    applyUntil(paymentDate(terms.startDate, k + 1, terms.paymentDay));
  }

  return { rows, applied };
}

// Compatibilidad: cuadro sin amortizaciones anticipadas.
export function calculateSchedule(terms: LoanTerms): ScheduleRow[] {
  return buildSchedule(terms).rows.map(({ source: _source, ...row }) => row);
}

export interface YearSummary {
  year: number;
  interest: number;
  principal: number;
  prepaid: number;
  endingPrincipal: number;
}

export function summarizeByYear(rows: ScheduleRow[], applied: AppliedPrepayment[] = []): YearSummary[] {
  const map = new Map<number, YearSummary>();
  const get = (year: number) =>
    map.get(year) ?? { year, interest: 0, principal: 0, prepaid: 0, endingPrincipal: 0 };

  for (const row of rows) {
    const year = Number(row.date.slice(0, 4));
    const current = get(year);
    current.interest = round(current.interest + row.interest);
    current.principal = round(current.principal + row.principal);
    current.endingPrincipal = row.pendingPrincipal;
    map.set(year, current);
  }
  for (const event of applied) {
    const year = Number(event.date.slice(0, 4));
    const current = get(year);
    current.prepaid = round(current.prepaid + event.amount);
    map.set(year, current);
  }
  return [...map.values()].sort((a, b) => a.year - b.year);
}

// Sin cuotas periódicas: los intereses se devengan cada día sobre el capital pendiente
// (base actual/365) y el capital sólo baja con las amortizaciones anticipadas, en su fecha.
export interface AccrualYear {
  year: number;
  interest: number;
  prepaid: number;
  endingPrincipal: number;
}

export function accrueByYear(
  principal: number,
  annualRate: number,
  startDate: string,
  prepayments: AppliedPrepayment[],
  endDate: string
): AccrualYear[] {
  const DAY = 24 * 60 * 60 * 1000;
  const events = new Map<string, number>();
  for (const p of prepayments) events.set(p.date, (events.get(p.date) ?? 0) + p.amount);

  const years = new Map<number, AccrualYear>();
  const yearOf = (year: number) => {
    const current = years.get(year) ?? { year, interest: 0, prepaid: 0, endingPrincipal: principal };
    years.set(year, current);
    return current;
  };

  let balance = principal;
  const end = Date.parse(`${endDate}T00:00:00Z`);
  for (let t = Date.parse(`${startDate}T00:00:00Z`); t <= end; t += DAY) {
    const iso = new Date(t).toISOString().slice(0, 10);
    const entry = yearOf(Number(iso.slice(0, 4)));
    if (balance > 0) entry.interest += (balance * annualRate) / 100 / 365;
    const event = events.get(iso);
    if (event && balance > 0) {
      const applied = Math.min(event, balance);
      balance -= applied;
      entry.prepaid += applied;
    }
    entry.endingPrincipal = balance;
  }

  return [...years.values()]
    .map((y) => ({
      year: y.year,
      interest: round(y.interest),
      prepaid: round(y.prepaid),
      endingPrincipal: round(y.endingPrincipal),
    }))
    .sort((a, b) => a.year - b.year);
}

export interface LoanStatus {
  paidInstallments: number;
  totalInstallments: number;
  pendingPrincipal: number;
  nextPayment: ScheduleRow | null;
}

// "Pagada" = cuota con fecha anterior o igual a hoy. No se cruza con el banco.
export function loanStatus(rows: ScheduleRow[], principal: number, today: string, applied: AppliedPrepayment[] = []): LoanStatus {
  const paid = rows.filter((row) => row.date <= today);
  const next = rows.find((row) => row.date > today) ?? null;
  const last = paid[paid.length - 1];
  const prepaidBefore = applied.filter((event) => event.date <= today).reduce((sum, event) => sum + event.amount, 0);
  return {
    paidInstallments: paid.length,
    totalInstallments: rows.length,
    pendingPrincipal: last ? last.pendingPrincipal : round(principal - prepaidBefore),
    nextPayment: next,
  };
}
