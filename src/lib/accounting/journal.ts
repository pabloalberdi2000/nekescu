import { and, eq, gte, inArray, isNull, ne } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  bankAccounts,
  bankTransactions,
  contacts,
  invoices,
  journalEntries,
  journalLines,
  mortgageInstallments,
  mortgages,
  properties,
  reconciliations,
} from '@/lib/db/schema';
import { loadRules, matchRule, type Rule } from '@/lib/accounting/rules';

export const ACCOUNTS = {
  bank: { code: '572', name: 'Bancos c/c' },
  clients: { code: '430', name: 'Clientes' },
  suppliers: { code: '400', name: 'Proveedores' },
  rentIncome: { code: '752', name: 'Ingresos por arrendamientos' },
  otherServices: { code: '629', name: 'Otros servicios' },
  mortgageInterest: { code: '6620000', name: 'Intereses de deudas con entidades de crédito' },
} as const;

// Agua: el suministro lo marca la dirección de la factura (propiedad), no el proveedor.
const WATER_BY_PROPERTY: Array<{ match: RegExp; account: { code: string; name: string } }> = [
  { match: /guias/i, account: { code: '6280002', name: 'Suministro agua - Guias' } },
  { match: /calerito/i, account: { code: '6280001', name: 'Suministro agua - Calerito' } },
];

type Account = { code: string; name: string };

// Cuenta de gasto de una factura recibida: agua por propiedad, resto por reglas, y por último 629.
export function receivedExpenseAccount(
  rules: Rule[],
  contactName: string | null,
  propertyName: string | null,
  description: string | null,
  total: number
): Account {
  if (/aguas/i.test(contactName ?? '')) {
    const byProperty = WATER_BY_PROPERTY.find((w) => w.match.test(propertyName ?? ''));
    if (byProperty) return byProperty.account;
  }
  const rule = matchRule(rules, {
    description: `${contactName ?? ''} ${description ?? ''}`,
    type: 'debit',
    amount: String(total),
  });
  if (rule) return { code: rule.accountCode, name: rule.accountName };
  return ACCOUNTS.otherServices;
}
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

// Los asientos generados (facturas, movimientos, cuotas) se recalculan desde cero en cada ejecución.
// Así una factura borrada, una factura que deja de estar vinculada a un cobro o un movimiento que
// cambia de cuenta no dejan asientos antiguos duplicados. Los asientos manuales no se tocan.
const GENERATED_SOURCES = ['invoice', 'bank_movement', 'mortgage_installment', 'amortization'];

// Amortización anual de la construcción de cada vivienda (inversión inmobiliaria: 682 contra 282).
// El terreno no se amortiza. Se prorratea por días desde la fecha de compra.
export const AMORTIZATION_YEAR = 2026;
export const BUILDING_RATE = 0.03;
const BUILDINGS: Array<{ match: RegExp; code: string; name: string }> = [
  { match: /guias/i, code: '2210001', name: 'Construcciones - Av. Nuestra Señora de las Guías' },
  { match: /calerito/i, code: '2210002', name: 'Construcciones - Calerito' },
];

async function generateAmortization(companyId: string) {
  const yearStart = Date.UTC(AMORTIZATION_YEAR, 0, 1);
  const yearEnd = Date.UTC(AMORTIZATION_YEAR, 11, 31);
  const yearDays = (yearEnd - yearStart) / DAY_MS + 1;
  const rows = await db.select().from(properties).where(eq(properties.companyId, companyId));

  for (const property of rows) {
    const building = BUILDINGS.find((b) => b.match.test(property.name));
    if (!building || !property.purchaseDate) continue;

    const lines = await db
      .select({ debit: journalLines.debit, credit: journalLines.credit })
      .from(journalLines)
      .where(eq(journalLines.accountCode, building.code));
    const cost = lines.reduce((total, line) => total + Number(line.debit) - Number(line.credit), 0);

    const purchase = property.purchaseDate;
    const purchaseDay = Date.UTC(purchase.getUTCFullYear(), purchase.getUTCMonth(), purchase.getUTCDate());
    const daysOwned = Math.round((yearEnd - Math.max(purchaseDay, yearStart)) / DAY_MS) + 1;
    if (daysOwned <= 0 || cost <= 0) continue;

    const amount = cents(cost * BUILDING_RATE * (daysOwned / yearDays));
    await insertEntry(
      companyId,
      new Date(yearEnd),
      `Amortización ${AMORTIZATION_YEAR} - ${property.name} (${BUILDING_RATE * 100}% s/ ${cost.toFixed(2)} €, ${daysOwned} días)`,
      'amortization',
      property.id,
      [
        { account: { code: '682', name: 'Amortización de inversiones inmobiliarias' }, debit: amount, credit: 0 },
        { account: { code: '282', name: 'Amortización acumulada inversiones inmobiliarias' }, debit: 0, credit: amount },
      ]
    );
  }
}

async function clearGeneratedEntries(companyId: string) {
  await db
    .delete(journalEntries)
    .where(and(eq(journalEntries.companyId, companyId), inArray(journalEntries.source, GENERATED_SOURCES)));
}

export async function generateJournalFrom2026(companyId: string) {
  await clearGeneratedEntries(companyId);
  const summary: { invoices: number; movements: number; mortgages?: number } = { invoices: 0, movements: 0 };

  const invoiceRows = await db
    .select({ invoice: invoices, contactName: contacts.name, propertyName: properties.name })
    .from(invoices)
    .leftJoin(contacts, eq(contacts.id, invoices.contactId))
    .leftJoin(properties, eq(properties.id, invoices.propertyId))
    .where(and(eq(invoices.companyId, companyId), gte(invoices.issueDate, FROM), ne(invoices.status, 'cancelled')));
  const doneInvoices = await existingSourceIds('invoice', invoiceRows.map((r) => r.invoice.id));
  const rules = await loadRules(companyId);

  for (const { invoice, contactName, propertyName } of invoiceRows) {
    if (doneInvoices.has(invoice.id)) continue;
    const total = Number(invoice.total);
    const label = `${invoice.series ?? ''}-${invoice.invoiceNumber ?? ''}`;
    const description = `Factura ${invoice.type === 'issued' ? 'emitida' : 'recibida'} ${label}`;

    const expense =
      invoice.type === 'received'
        ? receivedExpenseAccount(rules, contactName, propertyName, invoice.description ?? invoice.concept, total)
        : null;
    const lines: Line[] =
      invoice.type === 'issued'
        ? [
            { account: ACCOUNTS.clients, debit: total, credit: 0 },
            { account: ACCOUNTS.rentIncome, debit: 0, credit: total },
          ]
        : [
            { account: expense!, debit: total, credit: 0 },
            { account: ACCOUNTS.suppliers, debit: 0, credit: total },
          ];

    await insertEntry(companyId, invoice.issueDate, description, 'invoice', invoice.id, lines);
    summary.invoices++;
  }

  await generateAmortization(companyId);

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

  const plannedMortgage = await planMortgageInstallments(companyId, accountIds);
  const mortgageMovementIds = new Set(plannedMortgage.map((p) => p.movement.id));

  for (const { movement, invoiceType } of movementRows) {
    if (doneMovements.has(movement.id)) continue;
    if (mortgageMovementIds.has(movement.id)) continue;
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

  await bookMortgageInstallments(companyId, plannedMortgage, doneMovements, summary);

  return summary;
}

const MORTGAGE_CONCEPT = /liquid\.?\s*cuota\s*ptmo/i;
const DAY_MS = 24 * 60 * 60 * 1000;
const dayTime = (date: string | Date) =>
  typeof date === 'string' ? new Date(`${date}T00:00:00Z`).getTime() : Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());

type MortgagePlanItem = {
  installment: typeof mortgageInstallments.$inferSelect;
  movement: typeof bankTransactions.$inferSelect;
  account: Account;
};

// Empareja cada cuota del cuadro con el cargo bancario "Liquid. cuota ptmo" de mismo importe y fecha ±3 días.
async function planMortgageInstallments(companyId: string, accountIds: string[]) {
  const mortgageRows = await db
    .select({ id: mortgages.id, accountCode: mortgages.accountCode, accountName: mortgages.accountName })
    .from(mortgages)
    .where(eq(mortgages.companyId, companyId));
  if (mortgageRows.length === 0) return [] as MortgagePlanItem[];

  const installments = await db
    .select()
    .from(mortgageInstallments)
    .where(inArray(mortgageInstallments.mortgageId, mortgageRows.map((m) => m.id)));
  if (installments.length === 0) return [] as MortgagePlanItem[];

  const movements = await db
    .select()
    .from(bankTransactions)
    .where(and(inArray(bankTransactions.accountId, accountIds), gte(bankTransactions.transactionDate, FROM)));
  const candidates = movements.filter((m) => m.type === 'debit' && MORTGAGE_CONCEPT.test(m.description ?? ''));

  const used = new Set<string>();
  const plan: MortgagePlanItem[] = [];
  for (const installment of installments) {
    const target = dayTime(installment.installmentDate);
    const amount = Number(installment.amount);
    const movement = candidates
      .filter(
        (m) =>
          !used.has(m.id) &&
          Math.abs(Number(m.amount) - amount) < 0.005 &&
          Math.abs(dayTime(m.transactionDate) - target) <= 3 * DAY_MS
      )
      .sort((a, b) => Math.abs(dayTime(a.transactionDate) - target) - Math.abs(dayTime(b.transactionDate) - target))[0];
    if (!movement) continue;
    used.add(movement.id);
    const mortgage = mortgageRows.find((m) => m.id === installment.mortgageId)!;
    plan.push({ installment, movement, account: { code: mortgage.accountCode, name: mortgage.accountName } });
  }
  return plan;
}

// Contabiliza las cuotas emparejadas. Las que ya tienen asiento de movimiento (pagos anteriores) sólo se marcan como pagadas.
async function bookMortgageInstallments(
  companyId: string,
  plan: MortgagePlanItem[],
  doneMovements: Set<string | null>,
  summary: { invoices: number; movements: number; mortgages?: number }
) {
  let booked = 0;
  const doneInstallments = await existingSourceIds('mortgage_installment', plan.map((p) => p.installment.id));

  for (const { installment, movement, account } of plan) {
    // Sólo se contabiliza cuando el cargo real ya está en cuenta corriente (el emparejamiento sale de ahí).
    if (doneInstallments.has(installment.id) || doneMovements.has(movement.id)) {
      if (!installment.paid) await db.update(mortgageInstallments).set({ paid: true }).where(eq(mortgageInstallments.id, installment.id));
      continue;
    }
    const amount = Number(installment.amount);
    await insertEntry(
      companyId,
      movement.transactionDate,
      `Cuota hipoteca ${installment.installmentDate.slice(0, 7)} (capital ${installment.principal} / intereses ${installment.interest})`,
      'mortgage_installment',
      installment.id,
      [
        { account, debit: Number(installment.principal), credit: 0 },
        { account: ACCOUNTS.mortgageInterest, debit: Number(installment.interest), credit: 0 },
        { account: ACCOUNTS.bank, debit: 0, credit: amount },
      ]
    );
    await db.update(mortgageInstallments).set({ paid: true }).where(eq(mortgageInstallments.id, installment.id));
    booked++;
  }
  summary.mortgages = booked;
  return booked;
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
