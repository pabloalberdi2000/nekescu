import Link from 'next/link';
import { asc, eq, inArray } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankTransactions, loanInterestPayments, loanPrepayments, loans, mortgages, properties } from '@/lib/db/schema';
import { MortgagesManager, MortgageRow, PropertyOption } from '@/components/accounting/mortgages-manager';
import { LoansManager, LoanRow, InterestCandidate } from '@/components/financing/loans-manager';
import { accrueByYear, paymentDate } from '@/lib/loans/schedule';

export const dynamic = 'force-dynamic';

const tabClass = (active: boolean) =>
  `px-4 py-2 rounded-md text-sm font-medium ${active ? 'bg-indigo-600 text-white' : 'text-gray-700 hover:bg-gray-100'}`;

const round = (value: number) => Math.round(value * 100) / 100;

// Movimiento de intereses: "inte" o "intereses" como palabra (no dentro de otra, p. ej. "bankinterseguros").
const INTEREST_CONCEPT = /(^|[^a-z])(interes(es)?|inte)($|[^a-z])/i;

export default async function FinanciacionesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const activeTab = tab === 'prestamos' ? 'prestamos' : 'hipotecas';
  const companyId = process.env.DEFAULT_COMPANY_ID!;
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const currentYear = now.getUTCFullYear();
  const yearEnd = `${currentYear}-12-31`;

  let mortgageData: MortgageRow[] = [];
  let propertyRows: PropertyOption[] = [];
  let loanData: LoanRow[] = [];
  let candidates: InterestCandidate[] = [];
  
  if (activeTab === 'hipotecas') {
    const rows = await db
      .select({ mortgage: mortgages, propertyName: properties.name })
      .from(mortgages)
      .leftJoin(properties, eq(properties.id, mortgages.propertyId))
      .where(eq(mortgages.companyId, companyId))
      .orderBy(asc(mortgages.name));
    propertyRows = await db
      .select({ id: properties.id, name: properties.name })
      .from(properties)
      .where(eq(properties.companyId, companyId))
      .orderBy(asc(properties.name));
    mortgageData = rows.map((row) => ({
      id: row.mortgage.id,
      name: row.mortgage.name,
      loanNumber: row.mortgage.loanNumber,
      propertyName: row.propertyName,
      accountCode: row.mortgage.accountCode,
      accountName: row.mortgage.accountName,
      fileName: row.mortgage.fileName,
      hasFile: Boolean(row.mortgage.storagePath),
    }));
  } else {
    const loanRows = await db.select().from(loans).where(eq(loans.companyId, companyId)).orderBy(asc(loans.name));
    const ids = loanRows.map((l) => l.id);
    const allPrepayments = ids.length
      ? await db
          .select()
          .from(loanPrepayments)
          .where(inArray(loanPrepayments.loanId, ids))
          .orderBy(asc(loanPrepayments.prepaymentDate))
      : [];
    const allPayments = ids.length
      ? await db.select().from(loanInterestPayments).where(inArray(loanInterestPayments.loanId, ids))
      : [];

    // Importe ya repartido entre préstamos por movimiento bancario.
    const assignedByTx = new Map<string, number>();
    for (const p of allPayments) {
      assignedByTx.set(p.bankTransactionId, round((assignedByTx.get(p.bankTransactionId) ?? 0) + Number(p.amount)));
    }
    // Cargos bancarios de intereses (desde 2025) con importe pendiente de asignar.
    const movements = await db
      .select()
      .from(bankTransactions)
      .where(eq(bankTransactions.type, 'debit'))
      .orderBy(asc(bankTransactions.transactionDate));
    candidates = movements
      .map((m) => ({ m, remaining: round(Number(m.amount) - (assignedByTx.get(m.id) ?? 0)) }))
      .filter(({ m, remaining }) => remaining > 0.005 && m.transactionDate >= new Date('2025-01-01T00:00:00Z'))
      .filter(({ m }) => INTEREST_CONCEPT.test(m.description ?? '') || INTEREST_CONCEPT.test(m.notes ?? ''))
      .map(({ m, remaining }) => ({
        id: m.id,
        date: m.transactionDate.toISOString().slice(0, 10),
        amount: Number(m.amount),
        remaining,
        description: m.description ?? '',
      }));

    loanData = loanRows.map((loan) => {
      const principal = Number(loan.principal);
      const prepayments = allPrepayments
        .filter((p) => p.loanId === loan.id)
        .map((p) => ({ id: p.id, date: p.prepaymentDate, amount: Number(p.amount) }));
      const applied = prepayments.map((p) => ({ date: p.date, amount: p.amount }));

      // Intereses devengados por año desde la formalización hasta el cierre del año en curso.
      const accrued = accrueByYear(principal, Number(loan.annualRate), loan.startDate, applied, yearEnd);
      const paidByYear = new Map<number, number>();
      for (const p of allPayments.filter((x) => x.loanId === loan.id)) {
        const year = p.interestYear ?? Number(p.paymentDate.slice(0, 4));
        paidByYear.set(year, round((paidByYear.get(year) ?? 0) + Number(p.amount)));
      }
      const years = accrued.map((y) => ({ ...y, paid: paidByYear.get(y.year) ?? 0 }));

      // Acumulado hasta hoy: intereses devengados desde la formalización menos todo lo pagado.
      const accruedToDate = round(
        accrueByYear(principal, Number(loan.annualRate), loan.startDate, applied, today).reduce((sum, y) => sum + y.interest, 0)
      );
      const paidTotal = round(allPayments.filter((p) => p.loanId === loan.id).reduce((sum, p) => sum + Number(p.amount), 0));

      const current = years.find((y) => y.year === currentYear) ?? {
        year: currentYear,
        interest: 0,
        prepaid: 0,
        endingPrincipal: principal,
        paid: paidByYear.get(currentYear) ?? 0,
      };
      const history = years.filter((y) => y.year < currentYear);
      const pendingToday = round(principal - applied.filter((p) => p.date <= today).reduce((sum, p) => sum + p.amount, 0));
      const amortized = round(principal - current.endingPrincipal);
      // Capital pendiente al 1 de enero del año en curso: cierre del año anterior, o el capital si el préstamo es posterior.
      const startOfYearPending = history.find((y) => y.year === currentYear - 1)?.endingPrincipal ?? principal;

      return {
        id: loan.id,
        name: loan.name,
        lender: loan.lender,
        contractNumber: loan.contractNumber,
        principal,
        annualRate: Number(loan.annualRate),
        rateType: loan.rateType,
        maturityDate: paymentDate(loan.startDate, loan.termMonths, loan.paymentDay),
        pendingPrincipal: pendingToday,
        paidOff: pendingToday <= 0.005,
        accruedToDate,
        paidTotal,
        owedToDate: round(accruedToDate - paidTotal),
        startOfYearPending,
        amortized,
        amortizedPct: principal > 0 ? round((amortized / principal) * 100) : 0,
        current,
        history,
        prepayments,
        interestPayments: allPayments
          .filter((p) => p.loanId === loan.id)
          .map((p) => ({ id: p.id, date: p.paymentDate, amount: Number(p.amount) }))
          .sort((a, b) => a.date.localeCompare(b.date)),
      };
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Financiaciones</h1>
        <p className="text-gray-600 mt-2">Hipotecas y préstamos personales</p>
      </div>

      <div className="flex gap-2">
        <Link href="/dashboard/financiaciones?tab=hipotecas" className={tabClass(activeTab === 'hipotecas')}>
          Hipotecas
        </Link>
        <Link href="/dashboard/financiaciones?tab=prestamos" className={tabClass(activeTab === 'prestamos')}>
          Préstamos
        </Link>
      </div>

      {activeTab === 'hipotecas' ? (
        <MortgagesManager mortgages={mortgageData} properties={propertyRows} />
      ) : (
        <LoansManager loans={loanData} currentYear={currentYear} candidates={candidates} />
      )}
    </div>
  );
}
