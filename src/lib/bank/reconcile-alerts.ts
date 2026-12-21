import { and, eq, inArray, like, not } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankTransactions, journalEntries, reconciliations } from '@/lib/db/schema';

// Un aviso de Bankinter (creado por el cron con externalId "bankalert:…") se sustituye por el
// movimiento real del extracto cuando coincide en tipo, importe y fecha (±2 días). Si hay más de
// una candidata, no se cruza. Debe ejecutarse dentro de la misma transacción que la importación,
// antes del recálculo de saldos.

const DAY_MS = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 2;

type Executor = Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface AlertCrossResult {
  replaced: number;
  ambiguous: number;
  unmatched: number;
}

export async function replaceAlertsWithStatement(
  executor: Executor,
  accountId: string,
  importedIds: string[]
): Promise<AlertCrossResult> {
  const result: AlertCrossResult = { replaced: 0, ambiguous: 0, unmatched: 0 };
  if (importedIds.length === 0) return result;

  const imported = await executor
    .select()
    .from(bankTransactions)
    .where(and(inArray(bankTransactions.id, importedIds), not(like(bankTransactions.externalId, 'bankalert:%'))));

  const alerts = await executor
    .select()
    .from(bankTransactions)
    .where(and(eq(bankTransactions.accountId, accountId), like(bankTransactions.externalId, 'bankalert:%')));

  for (const alert of alerts) {
    const day = alert.transactionDate.getTime();
    const candidates = imported.filter(
      (m) =>
        m.type === alert.type &&
        Number(m.amount) === Number(alert.amount) &&
        Math.abs(m.transactionDate.getTime() - day) <= WINDOW_DAYS * DAY_MS
    );

    if (candidates.length === 0) {
      result.unmatched++;
      continue;
    }
    if (candidates.length > 1) {
      result.ambiguous++;
      continue;
    }

    const real = candidates[0];

    // El asiento del aviso (con la cuenta por defecto) se borra: el generador vuelve a crearlo
    // desde el movimiento real, con su concepto y sus reglas, así no queda nada en 629 por inercia.
    await executor
      .delete(journalEntries)
      .where(and(eq(journalEntries.source, 'bank_movement'), eq(journalEntries.sourceId, alert.id)));

    // La conciliación con factura (si la tenía) pasa al movimiento real.
    await executor
      .update(reconciliations)
      .set({ transactionId: real.id })
      .where(eq(reconciliations.transactionId, alert.id));

    // La cuenta asignada a mano en el aviso se conserva; el resto de datos viene del extracto.
    await executor
      .update(bankTransactions)
      .set({
        counterAccountCode: alert.counterAccountCode,
        counterAccountName: alert.counterAccountName,
        reconciled: alert.reconciled || real.reconciled,
        reconciledAt: alert.reconciledAt ?? real.reconciledAt,
      })
      .where(eq(bankTransactions.id, real.id));

    await executor.delete(bankTransactions).where(eq(bankTransactions.id, alert.id));
    result.replaced++;
  }

  return result;
}

