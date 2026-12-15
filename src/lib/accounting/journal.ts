import { and, eq, gte, inArray, isNull, ne } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  bankAccounts,
  bankTransactions,
  invoices,
  journalEntries,
  journalLines,
  reconciliations,
} from '@/lib/db/schema';
import { loadRules, matchRule } from '@/lib/accounting/rules';

export const ACCOUNTS = {
  bank: { code: '572', name: 'Bancos c/c' },
  clients: { code: '430', name: 'Clientes' },
  suppliers: { code: '400', name: 'Proveedores' },
  rentIncome: { code: '752', name: 'Ingresos por arrendamientos' },
  otherServices: { code: '629', name: 'Otros servicios' },
} as const;

type Account = { code: string; name: string };
type Line = { account: Account; debit: number; credit: number };

const FROM = new Date('2026-01-01');
const cents = (value: number) => Math.round(value * 100) / 100;

async function insertEntry(
  companyId: string,
  entryDate: Date,
  description: string,
  source: string,
  sourceId: string,
  lines: Line[]
) {
  await db.transaction(async (tx) => {
    const [entry] = await tx
      .insert(journalEntries)
      .values({ companyId, entryDate: entryDate.toISOString().slice(0, 10), description, source, sourceId })
      .returning({ id: journalEntries.id });
    await tx.insert(journalLines).values(
      lines.map((line) => ({
        entryId: entry.id,
        accountCode: line.account.code,
        accountName: line.account.name,
        debit: cents(line.debit).toFixed(2),
        credit: cents(line.credit).toFixed(2),
      }))
    );
  });
}

async function existingSourceIds(source: string, ids: string[]) {
  if (ids.length === 0) return new Set<string>();
  const rows = await db
    .select({ sourceId: journalEntries.sourceId })
    .from(journalEntries)
    .where(and(eq(journalEntries.source, source), inArray(journalEntries.sourceId, ids)));
  return new Set(rows.map((row) => row.sourceId));
}

export async function generateJournalFrom2026(companyId: string) {
  const summary = { invoices: 0, movements: 0 };

  const invoiceRows = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.companyId, companyId), gte(invoices.issueDate, FROM), ne(invoices.status, 'cancelled')));
  const doneInvoices = await existingSourceIds('invoice', invoiceRows.map((i) => i.id));

  for (const invoice of invoiceRows) {
    if (doneInvoices.has(invoice.id)) continue;
    const total = Number(invoice.total);
    const label = `${invoice.series ?? ''}-${invoice.invoiceNumber ?? ''}`;
    const description = `Factura ${invoice.type === 'issued' ? 'emitida' : 'recibida'} ${label}`;

    const lines: Line[] =
      invoice.type === 'issued'
        ? [
            { account: ACCOUNTS.clients, debit: total, credit: 0 },
            { account: ACCOUNTS.rentIncome, debit: 0, credit: total },
          ]
        : [
            { account: ACCOUNTS.otherServices, debit: total, credit: 0 },
            { account: ACCOUNTS.suppliers, debit: 0, credit: total },
          ];

    await insertEntry(companyId, invoice.issueDate, description, 'invoice', invoice.id, lines);
    summary.invoices++;
  }

  const accountIds = (
    await db.select({ id: bankAccounts.id }).from(bankAccounts).where(eq(bankAccounts.companyId, companyId))
  ).map((row) => row.id);
  if (accountIds.length === 0) return summary;

  const movementRows = await db
    .select({
      movement: bankTransactions,
      invoiceType: invoices.type,
    })
    .from(bankTransactions)
    .leftJoin(reconciliations, eq(reconciliations.transactionId, bankTransactions.id))
    .leftJoin(invoices, eq(invoices.id, reconciliations.invoiceId))
    .where(and(inArray(bankTransactions.accountId, accountIds), gte(bankTransactions.transactionDate, FROM)));

  const doneMovements = await existingSourceIds(
    'bank_movement',
    movementRows.map((row) => row.movement.id)
  );

  const rules = await loadRules(companyId);

  for (const { movement, invoiceType } of movementRows) {
    if (doneMovements.has(movement.id)) continue;
    const amount = Number(movement.amount);
    const isCredit = movement.type === 'credit';
    const rule = matchRule(rules, movement);

    let counter: Account;
    let description: string;
    if (invoiceType === 'issued') {
      counter = ACCOUNTS.clients;
      description = `Cobro factura emitida - ${movement.description ?? ''}`;
    } else if (invoiceType === 'received') {
      counter = ACCOUNTS.suppliers;
      description = `Pago factura recibida - ${movement.description ?? ''}`;
    } else if (movement.counterAccountCode) {
      counter = { code: movement.counterAccountCode, name: movement.counterAccountName ?? movement.counterAccountCode };
      description = `${isCredit ? 'Ingreso' : 'Gasto'} - ${movement.description ?? ''}`;
    } else if (rule) {
      counter = { code: rule.accountCode, name: rule.accountName };
      description = `${rule.name} - ${movement.description ?? ''}`;
    } else {
      counter = isCredit ? ACCOUNTS.rentIncome : ACCOUNTS.otherServices;
      description = `${isCredit ? 'Ingreso' : 'Gasto'} sin factura - ${movement.description ?? ''}`;
    }

    const lines: Line[] = isCredit
      ? [
          { account: ACCOUNTS.bank, debit: amount, credit: 0 },
          { account: counter, debit: 0, credit: amount },
        ]
      : [
          { account: counter, debit: amount, credit: 0 },
          { account: ACCOUNTS.bank, debit: 0, credit: amount },
        ];

    await insertEntry(companyId, movement.transactionDate, description, 'bank_movement', movement.id, lines);
    summary.movements++;
  }

  return summary;
}

export async function applyRulesToUnclassified(companyId: string) {
  const rules = await loadRules(companyId);
  const accountIds = (
    await db.select({ id: bankAccounts.id }).from(bankAccounts).where(eq(bankAccounts.companyId, companyId))
  ).map((row) => row.id);
  if (accountIds.length === 0) return 0;

  const rows = await db
    .select({ movement: bankTransactions })
    .from(bankTransactions)
    .leftJoin(reconciliations, eq(reconciliations.transactionId, bankTransactions.id))
    .where(
      and(
        inArray(bankTransactions.accountId, accountIds),
        isNull(bankTransactions.counterAccountCode),
        isNull(reconciliations.id)
      )
    );

  let applied = 0;
  for (const { movement } of rows) {
    const rule = matchRule(rules, movement);
    if (!rule) continue;
    await db
      .update(bankTransactions)
      .set({ counterAccountCode: rule.accountCode, counterAccountName: rule.accountName })
      .where(eq(bankTransactions.id, movement.id));
    const [entry] = await db
      .select({ id: journalEntries.id })
      .from(journalEntries)
      .where(and(eq(journalEntries.source, 'bank_movement'), eq(journalEntries.sourceId, movement.id)));
    if (entry) {
      await db
        .update(journalLines)
        .set({ accountCode: rule.accountCode, accountName: rule.accountName })
        .where(and(eq(journalLines.entryId, entry.id), ne(journalLines.accountCode, ACCOUNTS.bank.code)));
    }
    applied++;
  }
  return applied;
}

export async function refreshAccounting(companyId: string) {
  const applied = await applyRulesToUnclassified(companyId);
  const generated = await generateJournalFrom2026(companyId);
  return { reclassified: applied, ...generated };
}
