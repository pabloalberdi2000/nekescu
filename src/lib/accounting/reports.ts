import { and, eq, gte, lte, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { journalEntries, journalLines } from '@/lib/db/schema';

export interface TrialRow {
  code: string;
  name: string;
  debit: number;
  credit: number;
  balance: number;
}

export async function getTrialBalance(companyId: string, to: Date): Promise<TrialRow[]> {
  const rows = await db
    .select({
      code: journalLines.accountCode,
      name: sql<string>`max(${journalLines.accountName})`,
      debit: sql<string>`coalesce(sum(${journalLines.debit}), 0)`,
      credit: sql<string>`coalesce(sum(${journalLines.credit}), 0)`,
    })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.entryId))
    .where(and(eq(journalEntries.companyId, companyId), lte(journalEntries.entryDate, to)))
    .groupBy(journalLines.accountCode)
    .orderBy(journalLines.accountCode);

  return rows.map((row) => {
    const debit = Number(row.debit);
    const credit = Number(row.credit);
    return { code: row.code, name: row.name, debit, credit, balance: Math.round((debit - credit) * 100) / 100 };
  });
}

export interface BalanceSheet {
  activoNoCorriente: TrialRow[];
  activoCorriente: TrialRow[];
  patrimonioNeto: TrialRow[];
  pasivoNoCorriente: TrialRow[];
  pasivoCorriente: TrialRow[];
  totalActivo: number;
  totalPasivoPatrimonio: number;
}

const round = (value: number) => Math.round(value * 100) / 100;
const sumOf = (rows: TrialRow[]) => round(rows.reduce((total, row) => total + row.balance, 0));

export function buildBalanceSheet(trial: TrialRow[]): BalanceSheet {
  const withBalance = trial.filter((row) => Math.abs(row.balance) > 0.001);
  const isPnl = (row: TrialRow) => row.code.startsWith('6') || row.code.startsWith('7');

  const activoNoCorriente = withBalance.filter((row) => row.code.startsWith('2'));
  const activoCorriente = withBalance.filter(
    (row) => (row.code.startsWith('3') || row.code.startsWith('4') || row.code.startsWith('5')) && row.balance > 0
  );

  const flip = (row: TrialRow) => ({ ...row, balance: -row.balance });
  const patrimonioNeto = withBalance.filter((row) => row.code.startsWith('1') && !/^1(6|7|8)/.test(row.code)).map(flip);
  const pasivoNoCorriente = withBalance.filter((row) => /^1(6|7|8)/.test(row.code)).map(flip);
  const pasivoCorriente = withBalance
    .filter((row) => (row.code.startsWith('4') || row.code.startsWith('5')) && row.balance < 0)
    .map(flip);

  const resultado = round(-trial.filter(isPnl).reduce((total, row) => total + row.balance, 0));
  if (Math.abs(resultado) > 0.001) {
    patrimonioNeto.push({ code: '129', name: 'Resultado del ejercicio', debit: 0, credit: 0, balance: resultado });
  }

  const totalActivo = round(sumOf(activoNoCorriente) + sumOf(activoCorriente));
  const totalPasivoPatrimonio = round(sumOf(patrimonioNeto) + sumOf(pasivoNoCorriente) + sumOf(pasivoCorriente));

  return {
    activoNoCorriente,
    activoCorriente,
    patrimonioNeto,
    pasivoNoCorriente,
    pasivoCorriente,
    totalActivo,
    totalPasivoPatrimonio,
  };
}

export async function getPyg(companyId: string, year: number) {
  const from = new Date(`${year}-01-01`);
  const to = new Date(`${year}-12-31`);
  const rows = await db
    .select({
      code: journalLines.accountCode,
      name: sql<string>`max(${journalLines.accountName})`,
      debit: sql<string>`coalesce(sum(${journalLines.debit}), 0)`,
      credit: sql<string>`coalesce(sum(${journalLines.credit}), 0)`,
    })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.entryId))
    .where(
      and(
        eq(journalEntries.companyId, companyId),
        gte(journalEntries.entryDate, from),
        lte(journalEntries.entryDate, to),
        sql`${journalLines.accountCode} like '6%' or ${journalLines.accountCode} like '7%'`
      )
    )
    .groupBy(journalLines.accountCode)
    .orderBy(journalLines.accountCode);

  const lines = rows.map((row) => {
    const debit = Number(row.debit);
    const credit = Number(row.credit);
    const amount = row.code.startsWith('7') ? credit - debit : -(debit - credit);
    return { code: row.code, name: row.name, amount: Math.round(amount * 100) / 100 };
  });

  const ingresos = lines.filter((line) => line.code.startsWith('7'));
  const gastos = lines.filter((line) => line.code.startsWith('6'));
  const resultado = Math.round(lines.reduce((total, line) => total + line.amount, 0) * 100) / 100;

  return { ingresos, gastos, resultado };
}
