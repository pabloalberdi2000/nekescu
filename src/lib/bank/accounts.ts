import { sql, eq, and, or, isNull, isNotNull, lt } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankAccounts } from '@/lib/db/schema';
import { getAccountBalances, pickBalance, SessionResponse } from '@/lib/enable-banking/client';

export async function saveSessionAccounts(session: SessionResponse, companyId: string, bankName: string) {
  const consentExpiresAt = session.access?.valid_until ? new Date(session.access.valid_until) : null;

  const rows = session.accounts
    .filter((account) => account.account_id?.iban)
    .map((account) => ({
      companyId,
      name: account.name ?? account.account_id!.iban!,
      iban: account.account_id!.iban!,
      bankName,
      sessionId: session.session_id,
      accountUid: account.uid,
      currency: account.currency ?? 'EUR',
      consentExpiresAt,
    }));

  if (rows.length === 0) return 0;

  await db
    .insert(bankAccounts)
    .values(rows)
    .onConflictDoUpdate({
      target: bankAccounts.accountUid,
      set: {
        name: sql`excluded.name`,
        iban: sql`excluded.iban`,
        bankName: sql`excluded.bank_name`,
        sessionId: sql`excluded.session_id`,
        currency: sql`excluded.currency`,
        consentExpiresAt: sql`excluded.consent_expires_at`,
        updatedAt: new Date(),
      },
    });

  return rows.length;
}

const STALE_AFTER_MS = 60 * 60 * 1000;

export async function syncStaleBalances() {
  const threshold = new Date(Date.now() - STALE_AFTER_MS);
  const stale = await db
    .select({ id: bankAccounts.id })
    .from(bankAccounts)
    .where(
      and(
        isNotNull(bankAccounts.accountUid),
        or(isNull(bankAccounts.lastSyncAt), lt(bankAccounts.lastSyncAt, threshold))
      )
    )
    .limit(1);

  if (stale.length === 0) return [];
  return syncAllBalances();
}

export async function syncAllBalances() {
  const accounts = await db.select().from(bankAccounts).where(isNotNull(bankAccounts.accountUid));
  const results: { id: string; ok: boolean; error?: string }[] = [];

  for (const account of accounts) {
    try {
      const balance = pickBalance(await getAccountBalances(account.accountUid!));
      if (!balance) throw new Error('El banco no devolvió saldos');

      await db
        .update(bankAccounts)
        .set({
          balance: balance.balance_amount.amount,
          currency: balance.balance_amount.currency,
          lastSyncAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(bankAccounts.id, account.id));

      results.push({ id: account.id, ok: true });
    } catch (error) {
      console.error(`[bank] Error sincronizando cuenta ${account.id}:`, error);
      results.push({ id: account.id, ok: false, error: error instanceof Error ? error.message : 'Error desconocido' });
    }
  }

  return results;
}
