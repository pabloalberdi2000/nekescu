import { createHash } from 'crypto';
import { asc, eq, inArray } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankAccounts, bankTransactions } from '@/lib/db/schema';
import { InvalidStatementError, StatementRow } from '@/lib/bank/parse-statement';
import { replaceAlertsWithStatement, type AlertCrossResult } from '@/lib/bank/reconcile-alerts';

export class AccountNotFoundError extends Error {}

export interface ImportResult {
  added: number;
  duplicates: number;
  mismatches: number;
  balance: string;
  insertedIds: string[];
  alerts: AlertCrossResult;
}

const toCents = (value: string | number) => Math.round(Number(value) * 100);
const fromCents = (cents: number) => (cents / 100).toFixed(2);
const signedCents = (movement: { type: string; amount: string }) =>
  (movement.type === 'credit' ? 1 : -1) * toCents(movement.amount);

export async function importStatement(accountId: string, rows: StatementRow[]): Promise<ImportResult> {
  return db.transaction(async (tx) => {
    const [account] = await tx.select().from(bankAccounts).where(eq(bankAccounts.id, accountId));
    if (!account) throw new AccountNotFoundError('Cuenta no encontrada');

    // Un mismo movimiento puede aparecer dos veces en el mismo fichero: se numera la repetición
    const occurrences = new Map<string, number>();
    const keyed = rows.map((row) => {
      const base = [row.date, row.amount, row.concept, row.balance ?? ''].join('|');
      const occurrence = occurrences.get(base) ?? 0;
      occurrences.set(base, occurrence + 1);
      const hash = createHash('sha256').update(`${base}|${occurrence}`).digest('hex');
      return { row, externalId: `${accountId}:${hash}` };
    });

    const existing = await tx
      .select({ externalId: bankTransactions.externalId })
      .from(bankTransactions)
      .where(inArray(bankTransactions.externalId, keyed.map((item) => item.externalId)));
    const known = new Set(existing.map((item) => item.externalId));
    const fresh = keyed.filter((item) => !known.has(item.externalId));

    if (fresh.length === 0) {
      return { added: 0, duplicates: keyed.length, mismatches: 0, balance: account.balance ?? '0.00', insertedIds: [], alerts: { replaced: 0, ambiguous: 0, unmatched: 0 } };
    }

    const previous = await tx
      .select()
      .from(bankTransactions)
      .where(eq(bankTransactions.accountId, accountId))
      .orderBy(asc(bankTransactions.transactionDate), asc(bankTransactions.createdAt));

    let openingCents: number | null = account.initialBalance !== null ? toCents(account.initialBalance) : null;

    const oldest = previous[0];
    if (openingCents === null && oldest?.balanceAfter) {
      openingCents = toCents(oldest.balanceAfter) - signedCents(oldest);
    }

    if (openingCents === null) {
      const firstRow = fresh[0].row;
      if (firstRow.balance === null) {
        throw new InvalidStatementError(
          'La cuenta no tiene saldo inicial y el fichero no incluye la columna de saldo'
        );
      }
      openingCents = toCents(firstRow.balance) - toCents(firstRow.amount);
    }

    const insertBase = Date.now();
    const inserted = await tx.insert(bankTransactions).values(
      fresh.map(({ row, externalId }, index) => ({
        accountId,
        externalId,
        transactionDate: new Date(row.date),
        valueDate: row.valueDate ? new Date(row.valueDate) : null,
        type: Number(row.amount) >= 0 ? ('credit' as const) : ('debit' as const),
        amount: Math.abs(Number(row.amount)).toFixed(2),
        currency: account.currency,
        description: row.concept,
        rawData: { ...row },
        createdAt: new Date(insertBase + index),
      }))
    ).returning({ id: bankTransactions.id });

    // Los avisos del cron que tengan su movimiento real en este fichero se sustituyen ANTES de
    // recalcular saldos, para que el aviso no cuente dos veces.
    const alerts = await replaceAlertsWithStatement(
      tx,
      accountId,
      inserted.map((row) => row.id)
    );

    const all = await tx
      .select()
      .from(bankTransactions)
      .where(eq(bankTransactions.accountId, accountId))
      .orderBy(asc(bankTransactions.transactionDate), asc(bankTransactions.createdAt));

    const fileBalances = new Map(
      fresh
        .filter((item) => item.row.balance !== null)
        .map((item) => [item.externalId, toCents(item.row.balance!)])
    );

    let running = openingCents;
    let mismatches = 0;

    for (const movement of all) {
      running += signedCents(movement);

      if (movement.balanceAfter === null || toCents(movement.balanceAfter) !== running) {
        await tx
          .update(bankTransactions)
          .set({ balanceAfter: fromCents(running) })
          .where(eq(bankTransactions.id, movement.id));
      }

      const fileBalance = movement.externalId ? fileBalances.get(movement.externalId) : undefined;
      if (fileBalance !== undefined && fileBalance !== running) mismatches++;
    }

    const finalBalance = fromCents(running);

    await tx
      .update(bankAccounts)
      .set({
        initialBalance: fromCents(openingCents),
        balance: finalBalance,
        updatedAt: new Date(),
      })
      .where(eq(bankAccounts.id, accountId));

    return {
      added: fresh.length,
      duplicates: keyed.length - fresh.length,
      mismatches,
      balance: finalBalance,
      insertedIds: inserted.map((row) => row.id),
      alerts,
    };
  });
}
