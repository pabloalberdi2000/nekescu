import { and, between, eq, inArray, isNull, ne, or } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  bankAccounts,
  bankTransactions,
  invoices,
  processedEmails,
  reconciliations,
} from '@/lib/db/schema';
import { gmailGet } from '@/lib/gmail/oauth';
import { parseBankAlert } from '@/lib/ai/parse-bank-alert';

// Avisos de movimiento de Bankinter por correo. Sólo sirven para crear el movimiento
// si Enable Banking todavía no lo ha traído; el origen principal de movimientos sigue siendo Enable Banking.

const DAY_MS = 24 * 60 * 60 * 1000;
const DUP_WINDOW_DAYS = 3;
const INVOICE_WINDOW_DAYS = 60;

// Mismo concepto que usa el extracto (ver MORTGAGE_CONCEPT en accounting/journal.ts): así la cuota
// de hipoteca del aviso se empareja con su fila del cuadro de amortización al generar el diario.
const MORTGAGE_DESCRIPTION = 'Liquid. cuota ptmo';

interface Part {
  mimeType?: string;
  body?: { data?: string };
  parts?: Part[];
}

interface GmailFull {
  internalDate: string;
  payload: Part & { headers?: { name: string; value: string }[] };
}

function bodyText(part: Part, out: string[] = []) {
  if (part.body?.data && (part.mimeType === 'text/plain' || part.mimeType === 'text/html')) {
    out.push(Buffer.from(part.body.data, 'base64url').toString('utf8'));
  }
  part.parts?.forEach((child) => bodyText(child, out));
  return out;
}

export interface AlertResult {
  messageId: string;
  date: string;
  status:
    | 'created'
    | 'duplicate'
    | 'unknown_account'
    | 'not_parsed'
    | 'not_movement'
    | 'balance_mismatch'
    | 'dry_run';
  detail?: string;
  invoiceLinked?: string | null;
}

export async function processBankinterAlerts(
  companyId: string,
  options: { days?: number; dryRun?: boolean } = {}
): Promise<AlertResult[]> {
  const days = options.days ?? 2;
  const dryRun = options.dryRun ?? false;
  const results: AlertResult[] = [];

  const list = await gmailGet<{ messages?: { id: string }[] }>('/messages', {
    q: `from:bankinter newer_than:${days}d`,
    maxResults: '50',
  });
  const ids = (list.messages ?? []).map((m) => m.id);
  if (ids.length === 0) return results;

  const keys = ids.map((id) => `bankalert:${id}`);
  const done = await db
    .select({ messageId: processedEmails.messageId })
    .from(processedEmails)
    .where(inArray(processedEmails.messageId, keys));
  const doneKeys = new Set(done.map((row) => row.messageId));

  for (const id of ids) {
    const key = `bankalert:${id}`;
    if (doneKeys.has(key)) continue;

    const message = await gmailGet<GmailFull>(`/messages/${id}`, { format: 'full' });
    const date = new Date(Number(message.internalDate));
    const day = date.toISOString().slice(0, 10);
    const text = bodyText(message.payload).join(' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const parsed = await parseBankAlert(text);

    if (!parsed.isBankMovement) {
      results.push({ messageId: id, date: day, status: 'not_movement' });
      if (!dryRun) await markProcessed(key, 'bank_alert_not_movement');
      continue;
    }

    // Validación: sin tipo, importe o cuenta válidos no se crea nada.
    const valid =
      (parsed.movementType === 'credit' || parsed.movementType === 'debit') &&
      typeof parsed.amount === 'number' &&
      parsed.amount > 0 &&
      !!parsed.accountLast4;
    if (!valid) {
      results.push({ messageId: id, date: day, status: 'not_parsed', detail: JSON.stringify(parsed) });
      if (!dryRun) await markProcessed(key, 'bank_alert_not_parsed');
      continue;
    }
    const alert = {
      last4: parsed.accountLast4!,
      type: parsed.movementType!,
      amount: Math.round(parsed.amount! * 100) / 100,
      finalBalance: parsed.finalBalance,
    };

    const accountRow = await findAccountByLast4(companyId, alert.last4);
    if (!accountRow) {
      results.push({ messageId: id, date: day, status: 'unknown_account', detail: `…${alert.last4}` });
      if (!dryRun) await markProcessed(key, 'bank_alert_unknown_account');
      continue;
    }

    // Validación de saldo: sólo informativa. El saldo de la base de datos puede ir por detrás de la
    // última importación, así que una diferencia se marca para revisar y no bloquea el registro.
    const mismatch = (() => {
      if (alert.finalBalance === null || accountRow.balance === null) return null;
      const expected = Math.round((Number(accountRow.balance) + (alert.type === 'credit' ? alert.amount : -alert.amount)) * 100) / 100;
      return Math.abs(expected - alert.finalBalance) > 0.01 ? `saldo correo ${alert.finalBalance} vs esperado ${expected}` : null;
    })();

    const signed = alert.type === 'credit' ? alert.amount : -alert.amount;
    const day0 = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    const duplicate = await db
      .select({ id: bankTransactions.id })
      .from(bankTransactions)
      .where(
        and(
          eq(bankTransactions.accountId, accountRow.id),
          eq(bankTransactions.type, alert.type),
          eq(bankTransactions.amount, alert.amount.toFixed(2)),
          between(
            bankTransactions.transactionDate,
            new Date(day0 - DUP_WINDOW_DAYS * DAY_MS),
            new Date(day0 + DUP_WINDOW_DAYS * DAY_MS)
          )
        )
      );
    if (duplicate.length > 0) {
      results.push({ messageId: id, date: day, status: 'duplicate', detail: `${alert.amount} € ya registrado` });
      if (!dryRun) await markProcessed(key, 'bank_alert_duplicate');
      continue;
    }

    if (dryRun) {
      const invoiceId = await findInvoiceFor(companyId, alert.type, alert.amount, date);
      results.push({
        messageId: id,
        date: day,
        status: 'dry_run',
        detail: `${alert.type === 'credit' ? 'ingreso' : 'cargo'} ${signed} € en cuenta …${alert.last4}; saldo final ${alert.finalBalance ?? '?'} €`,
        invoiceLinked: invoiceId ? 'factura candidata encontrada' : null,
      });
      continue;
    }

    const [created] = await db
      .insert(bankTransactions)
      .values({
        accountId: accountRow.id,
        externalId: key,
        transactionDate: new Date(day0),
        type: alert.type,
        amount: alert.amount.toFixed(2),
        balanceAfter: alert.finalBalance === null ? null : alert.finalBalance.toFixed(2),
        description:
          parsed.category === 'mortgage_installment'
            ? `${MORTGAGE_DESCRIPTION} - Aviso Bankinter cargo`
            : `Aviso Bankinter ${alert.type === 'credit' ? 'ingreso' : 'cargo'}`,
        rawData: { source: 'gmail', messageId: id, date: day, mismatch },
      })
      .returning({ id: bankTransactions.id });

    // El saldo del aviso es el saldo final del banco; si no viene, se suma el movimiento al saldo actual.
    await db
      .update(bankAccounts)
      .set({
        balance: (alert.finalBalance ?? Number(accountRow.balance ?? 0) + signed).toFixed(2),
      })
      .where(eq(bankAccounts.id, accountRow.id));

    const invoiceId = await findInvoiceFor(companyId, alert.type, alert.amount, date);
    if (invoiceId) {
      await db.insert(reconciliations).values({ transactionId: created.id, invoiceId, matchType: 'auto' });
      await db
        .update(invoices)
        .set({ status: 'paid', updatedAt: new Date() })
        .where(and(eq(invoices.id, invoiceId), ne(invoices.status, 'cancelled')));
      await db
        .update(bankTransactions)
        .set({ reconciled: true, reconciledAt: new Date() })
        .where(eq(bankTransactions.id, created.id));
    }

    await markProcessed(key, 'bank_alert_imported', invoiceId);
    results.push({
      messageId: id,
      date: day,
      status: mismatch ? 'balance_mismatch' : 'created',
      detail: mismatch ?? undefined,
      invoiceLinked: invoiceId,
    });
  }

  return results;
}

async function findAccountByLast4(companyId: string, last4: string) {
  const rows = await db
    .select()
    .from(bankAccounts)
    .where(eq(bankAccounts.companyId, companyId));
  return rows.find((row) => row.iban.replace(/\s/g, '').endsWith(last4)) ?? null;
}

// Ingreso: factura emitida por ese importe, o abono (factura recibida negativa) por ese importe.
// Cargo: factura recibida por ese importe. Sólo si hay una única candidata.
async function findInvoiceFor(companyId: string, type: 'credit' | 'debit', amount: number, date: Date) {
  const from = new Date(date.getTime() - INVOICE_WINDOW_DAYS * DAY_MS);
  const to = new Date(date.getTime() + INVOICE_WINDOW_DAYS * DAY_MS);
  const positive = amount.toFixed(2);
  const negative = (-amount).toFixed(2);

  const match =
    type === 'credit'
      ? or(
          and(eq(invoices.type, 'issued'), eq(invoices.total, positive)),
          and(eq(invoices.type, 'received'), eq(invoices.total, negative))
        )
      : and(eq(invoices.type, 'received'), eq(invoices.total, positive));

  const candidates = await db
    .select({ id: invoices.id })
    .from(invoices)
    .leftJoin(reconciliations, eq(reconciliations.invoiceId, invoices.id))
    .where(
      and(
        eq(invoices.companyId, companyId),
        match,
        between(invoices.issueDate, from, to),
        ne(invoices.status, 'cancelled'),
        ne(invoices.status, 'paid'),
        isNull(reconciliations.id)
      )
    );

  if (candidates.length !== 1) return null;
  return candidates[0].id;
}

async function markProcessed(messageId: string, status: string, invoiceId: string | null = null) {
  await db.insert(processedEmails).values({ messageId, status, invoiceId }).onConflictDoNothing();
}
