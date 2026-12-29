import Link from 'next/link';
import { asc, eq, inArray } from 'drizzle-orm';
import { db } from '@/lib/db';
import { loanInstallments, loanPrepayments, loans, mortgages, properties } from '@/lib/db/schema';
import { MortgagesManager, MortgageRow, PropertyOption } from '@/components/accounting/mortgages-manager';
import { LoansManager, LoanRow } from '@/components/financing/loans-manager';
import { loanStatus, summarizeByYear, ScheduleRow, AppliedPrepayment } from '@/lib/loans/schedule';

export const dynamic = 'force-dynamic';

const tabClass = (active: boolean) =>
  `px-4 py-2 rounded-md text-sm font-medium ${active ? 'bg-indigo-600 text-white' : 'text-gray-700 hover:bg-gray-100'}`;

export default async function FinanciacionesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const activeTab = tab === 'prestamos' ? 'prestamos' : 'hipotecas';
  const companyId = process.env.DEFAULT_COMPANY_ID!;
  const today = new Date().toISOString().slice(0, 10);
  const currentYear = new Date().getFullYear();

  let mortgageData: MortgageRow[] = [];
  let propertyRows: PropertyOption[] = [];
  let loanData: LoanRow[] = [];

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
    const allInstallments = ids.length
      ? await db
          .select()
          .from(loanInstallments)
          .where(inArray(loanInstallments.loanId, ids))
          .orderBy(asc(loanInstallments.installmentDate))
      : [];
    const allPrepayments = ids.length
      ? await db
          .select()
          .from(loanPrepayments)
          .where(inArray(loanPrepayments.loanId, ids))
          .orderBy(asc(loanPrepayments.prepaymentDate))
      : [];

    loanData = loanRows.map((loan) => {
      const installments = allInstallments.filter((i) => i.loanId === loan.id);
      const rows: ScheduleRow[] = installments.map((i) => ({
        date: i.installmentDate,
        amount: Number(i.amount),
        principal: Number(i.principal),
        interest: Number(i.interest),
        pendingPrincipal: Number(i.pendingPrincipal),
      }));
      const prepayments = allPrepayments.filter((p) => p.loanId === loan.id);
      const applied: AppliedPrepayment[] = prepayments.map((p) => ({ date: p.prepaymentDate, amount: Number(p.amount) }));
      const status = loanStatus(rows, Number(loan.principal), today, applied);
      return {
        id: loan.id,
        name: loan.name,
        lender: loan.lender,
        contractNumber: loan.contractNumber,
        principal: Number(loan.principal),
        annualRate: Number(loan.annualRate),
        rateType: loan.rateType,
        termMonths: loan.termMonths,
        source: installments.find((i) => i.source === 'contract') ? 'contract' : 'calculated',
        paidInstallments: status.paidInstallments,
        totalInstallments: status.totalInstallments,
        pendingPrincipal: status.pendingPrincipal,
        nextPaymentDate: status.nextPayment?.date ?? null,
        nextPaymentAmount: status.nextPayment?.amount ?? null,
        years: summarizeByYear(rows, applied),
        prepayments: prepayments.map((p) => ({
          id: p.id,
          date: p.prepaymentDate,
          amount: Number(p.amount),
          mode: p.mode,
        })),
      };
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Financiaciones</h1>
        <p className="text-gray-600 mt-2">Hipotecas y préstamos personales con sus cuadros de amortización</p>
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
        <LoansManager loans={loanData} currentYear={currentYear} />
      )}
    </div>
  );
}
