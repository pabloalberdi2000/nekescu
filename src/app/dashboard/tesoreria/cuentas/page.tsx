import { asc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankAccounts } from '@/lib/db/schema';
import { SyncButton } from '@/components/bank/sync-button';
import { AccountActions, NewAccountButton } from '@/components/bank/bank-account-controls';

export const dynamic = 'force-dynamic';

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const dateTime = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'short' });
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const ERROR_MESSAGES: Record<string, string> = {
  bank: 'No se pudo completar la conexión con el banco. Inténtalo de nuevo.',
  connect: 'No se pudo iniciar la conexión con el banco.',
};

export default async function CuentasPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  const accounts = await db.select().from(bankAccounts).orderBy(asc(bankAccounts.name));

  const total = accounts.reduce((sum, account) => sum + Number(account.balance ?? 0), 0);
  const hasLinked = accounts.some((account) => account.accountUid);
  const soonExpiring = accounts.some(
    (account) => account.consentExpiresAt && account.consentExpiresAt.getTime() - Date.now() < WEEK_MS
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Cuentas Bancarias</h1>
          <p className="text-gray-600 mt-2">Saldos de tus cuentas, creadas a mano o conectadas por Open Banking</p>
        </div>
        <div className="flex gap-3">
          <NewAccountButton />
          {hasLinked && <SyncButton />}
          <a
            href="/api/bank/connect"
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
          >
            Conectar banco
          </a>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4">
          {ERROR_MESSAGES[error] ?? 'Se produjo un error con la conexión bancaria.'}
        </div>
      )}

      {soonExpiring && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-4">
          Alguna conexión caduca en menos de una semana. Vuelve a conectar el banco para renovarla.
        </div>
      )}

      {accounts.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No hay cuentas</h3>
          <p className="text-gray-600">Crea una cuenta con &quot;Nueva cuenta&quot; o conecta tu banco</p>
        </div>
      ) : (
        <>
          <div className="bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl p-6 shadow">
            <p className="text-sm opacity-80">Saldo total consolidado</p>
            <p className="text-4xl font-bold mt-1">{eur.format(total)}</p>
            <p className="text-sm opacity-80 mt-2">{accounts.length} cuenta(s)</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {accounts.map((account) => (
              <div key={account.id} className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-gray-900">{account.bankName ?? 'Banco'}</p>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium bg-gray-100 text-gray-600 px-2 py-1 rounded-full">
                      {account.accountUid ? 'Open Banking' : 'Manual'}
                    </span>
                    <span className="text-xs font-medium bg-gray-100 text-gray-600 px-2 py-1 rounded-full">
                      {account.currency}
                    </span>
                  </div>
                </div>
                <p className="text-sm text-gray-500 mt-1">{account.name}</p>
                <p className="text-sm text-gray-500 font-mono mt-1">•••• {account.iban.slice(-4)}</p>
                <p className="text-3xl font-bold text-gray-900 mt-4">
                  {account.balance !== null ? eur.format(Number(account.balance)) : 'Sin saldo'}
                </p>
                <div className="text-xs text-gray-500 mt-4 space-y-1">
                  <p>Última actualización: {account.lastSyncAt ? dateTime.format(account.lastSyncAt) : 'nunca'}</p>
                  {account.consentExpiresAt && (
                    <p>Conexión válida hasta: {dateTime.format(account.consentExpiresAt)}</p>
                  )}
                </div>
                <div className="flex justify-end mt-4">
                  <AccountActions account={account} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
