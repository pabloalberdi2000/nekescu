import { and, asc, eq, gte, inArray, isNotNull, lte, ne } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  invoices,
  journalEntries,
  journalLines,
  mortgageInstallments,
  mortgages,
  properties,
} from '@/lib/db/schema';

// Ratios financieros del año. Ingresos y gastos salen del diario; los gastos de cada vivienda
// (facturas recibidas, intereses de su hipoteca y su amortización) se asignan directamente.
// Los gastos sin vivienda se reparten a partes iguales. Los intereses de préstamos particulares
// (6620001) son financieros de la sociedad y no se reparten entre viviendas.

const round = (value: number) => Math.round(value * 100) / 100;

export interface PropertyRatio {
  id: string;
  name: string;
  rent: number;
  ownExpenses: number;
  mortgageInterest: number;
  amortization: number;
  sharedExpenses: number;
  netResult: number;
  mortgageCuotas: number;
  mortgageTotal: number;
  base: number;
  roi: number | null;
}

export interface CompanyRatios {
  year: number;
  income: number;
  operatingExpenses: number;
  ebitda: number;
  amortization: number;
  ebit: number;
  interest: number;
  resultBeforeTax: number;
  sharedExpenses: number;
  properties: PropertyRatio[];
}

export async function getRatios(companyId: string, year: number): Promise<CompanyRatios> {
  const yearFrom = `${year}-01-01`;
  const yearTo = `${year}-12-31`;

  const lines = await db
    .select({
      code: journalLines.accountCode,
      debit: journalLines.debit,
      credit: journalLines.credit,
      source: journalEntries.source,
      sourceId: journalEntries.sourceId,
    })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.entryId))
    .where(
      and(
        eq(journalEntries.companyId, companyId),
        gte(journalEntries.entryDate, yearFrom),
        lte(journalEntries.entryDate, yearTo)
      )
    );

  const props = await db.select().from(properties).where(eq(properties.companyId, companyId));

  const installmentRows = await db
    .select({ installmentId: mortgageInstallments.id, propertyId: mortgages.propertyId })
    .from(mortgageInstallments)
    .innerJoin(mortgages, eq(mortgages.id, mortgageInstallments.mortgageId))
    .where(eq(mortgages.companyId, companyId));
  const propertyOfInstallment = new Map(installmentRows.map((row) => [row.installmentId, row.propertyId]));

  const propertyInvoices = await db
    .select({ type: invoices.type, propertyId: invoices.propertyId, total: invoices.total })
    .from(invoices)
    .where(
      and(
        eq(invoices.companyId, companyId),
        isNotNull(invoices.propertyId),
        gte(invoices.issueDate, new Date(`${yearFrom}T00:00:00Z`)),
        lte(invoices.issueDate, new Date(`${yearTo}T23:59:59Z`)),
        ne(invoices.status, 'cancelled')
      )
    );

  // Sociedad: grupo 7 ingresos; grupo 6 gastos de explotación; 68x amortización; 66x intereses.
  let income = 0;
  let operatingExpenses = 0;
  let amortization = 0;
  let interest = 0;
  for (const line of lines) {
    const debit = Number(line.debit);
    const credit = Number(line.credit);
    if (line.code.startsWith('7')) income += credit - debit;
    else if (line.code.startsWith('68')) amortization += debit - credit;
    else if (line.code.startsWith('66')) interest += debit - credit;
    else if (line.code.startsWith('6')) operatingExpenses += debit - credit;
  }

  // Gastos ligados a una vivienda (ya incluidos en operatingExpenses) se restan antes de repartir.
  const ownExpensesByProperty = new Map<string, number>();
  const rentByProperty = new Map<string, number>();
  for (const invoice of propertyInvoices) {
    const map = invoice.type === 'issued' ? rentByProperty : ownExpensesByProperty;
    map.set(invoice.propertyId!, (map.get(invoice.propertyId!) ?? 0) + Number(invoice.total));
  }
  const ownExpensesTotal = [...ownExpensesByProperty.values()].reduce((a, b) => a + b, 0);
  const sharedExpenses = Math.max(0, operatingExpenses - ownExpensesTotal);
  const sharePerProperty = props.length ? sharedExpenses / props.length : 0;

  // Intereses y amortización asignados a cada vivienda.
  const interestByProperty = new Map<string, number>();
  const amortizationByProperty = new Map<string, number>();
  for (const line of lines) {
    if (line.source === 'mortgage_installment' && line.code === '6620000' && line.sourceId) {
      const propertyId = propertyOfInstallment.get(line.sourceId);
      if (propertyId) interestByProperty.set(propertyId, (interestByProperty.get(propertyId) ?? 0) + Number(line.debit));
    }
    if (line.source === 'amortization' && line.sourceId && line.code.startsWith('68')) {
      amortizationByProperty.set(line.sourceId, (amortizationByProperty.get(line.sourceId) ?? 0) + Number(line.debit));
    }
  }

  // Hipoteca por vivienda: capital inicial (principal + pendiente tras la 1ª cuota) y cuotas del año.
  const mortgageCapital = new Map<string, number>();
  const mortgageCuotas = new Map<string, number>();
  const mortgageRows = await db
    .select({
      propertyId: mortgages.propertyId,
      installmentDate: mortgageInstallments.installmentDate,
      amount: mortgageInstallments.amount,
      principal: mortgageInstallments.principal,
      pendingPrincipal: mortgageInstallments.pendingPrincipal,
    })
    .from(mortgageInstallments)
    .innerJoin(mortgages, eq(mortgages.id, mortgageInstallments.mortgageId))
    .where(eq(mortgages.companyId, companyId))
    .orderBy(asc(mortgageInstallments.installmentDate));
  const firstSeen = new Set<string>();
  for (const row of mortgageRows) {
    if (!row.propertyId) continue;
    if (!firstSeen.has(row.propertyId)) {
      firstSeen.add(row.propertyId);
      mortgageCapital.set(row.propertyId, Number(row.principal) + Number(row.pendingPrincipal));
    }
    if (row.installmentDate >= yearFrom && row.installmentDate <= yearTo) {
      mortgageCuotas.set(row.propertyId, (mortgageCuotas.get(row.propertyId) ?? 0) + Number(row.amount));
    }
  }

  const propertyRatios: PropertyRatio[] = props.map((property) => {
    const rent = rentByProperty.get(property.id) ?? 0;
    const ownExpenses = ownExpensesByProperty.get(property.id) ?? 0;
    const mortgageInterest = interestByProperty.get(property.id) ?? 0;
    const amort = amortizationByProperty.get(property.id) ?? 0;
    // Resultado de explotación de la vivienda: amortización incluida (es un gasto del año).
    const netResult = rent - ownExpenses - mortgageInterest - amort - sharePerProperty;
    // ROI = (ingresos − gastos propios − cuotas de la hipoteca en el año) / (precio de compra − hipoteca total) × 100.
    // Sin gastos generales (se reparten a partes iguales y no son de la vivienda) ni amortización (no sale de caja).
    const mortgageCuotasYear = mortgageCuotas.get(property.id) ?? 0;
    const mortgageTotal = mortgageCapital.get(property.id) ?? 0;
    const cashIncome = rent - ownExpenses - mortgageCuotasYear;
    const base = Number(property.purchasePrice ?? 0) - mortgageTotal;
    return {
      id: property.id,
      name: property.name,
      rent: round(rent),
      ownExpenses: round(ownExpenses),
      mortgageInterest: round(mortgageInterest),
      amortization: round(amort),
      sharedExpenses: round(sharePerProperty),
      netResult: round(netResult),
      mortgageCuotas: round(mortgageCuotasYear),
      mortgageTotal: round(mortgageTotal),
      base: round(base),
      roi: base > 0 ? round((cashIncome / base) * 100) : null,
    };
  });

  const ebitda = income - operatingExpenses;
  const ebit = ebitda - amortization;
  return {
    year,
    income: round(income),
    operatingExpenses: round(operatingExpenses),
    ebitda: round(ebitda),
    amortization: round(amortization),
    ebit: round(ebit),
    interest: round(interest),
    resultBeforeTax: round(ebit - interest),
    sharedExpenses: round(sharedExpenses),
    properties: propertyRatios,
  };
}
