import { asc, desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankAccounts, bankTransactions } from '@/lib/db/schema';
import { StatementUpload } from '@/components/bank/statement-upload';
import { AccountSelector } from '@/components/bank/account-selector';

export const dynamic = 'force-dynamic';

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const dateFormat = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC' });

export default async function MovimientosPage({
  searchParams,
}: {
  searchParams: Promise<{ account?: string }>;
}) {
  const { account: accountId } = await searchParams;

  const accounts = await db.select().from(bankAccounts).orderBy(asc(bankAccounts.name));
  const selected = accounts.find((account) => account.id === accountId);

  const movements = selected
    ? await db
        .select()
        .from(bankTransactions)
        .where(eq(bankTransactions.accountId, selected.id))
        .orderBy(desc(bankTransactions.transactionDate), desc(bankTransactions.createdAt))
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Movimientos Bancarios</h1>
        <p className="text-gray-600 mt-2">Selecciona una cuenta para ver y cargar sus movimientos</p>
      </div>

      {accounts.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <p className="text-gray-600">Primero crea una cuenta en Tesorería → Cuentas</p>
        </div>
      ) : (
        <AccountSelector
          accounts={accounts.map((account) => ({
            id: account.id,
            name: account.name,
            bankName: account.bankName,
            iban: account.iban,
          }))}
          selectedId={selected?.id}
        />
      )}

      {selected && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-500">{selected.name}</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">
              {selected.balance !== null ? eur.format(Number(selected.balance)) : 'Sin saldo'}
            </p>
          </div>
          <p className="text-sm text-gray-500">{movements.length} movimiento(s)</p>
        </div>
      )}

      {accounts.length > 0 && <StatementUpload accountId={selected?.id} />}

      {selected && (
        <>
          {movements.length === 0 ? (
            <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
              <p className="text-gray-600">Esta cuenta todavía no tiene movimientos</p>
            </div>
          ) : (
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Fecha</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Concepto</th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Importe</th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Saldo</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {movements.map((movement) => {
                      const signed = (movement.type === 'credit' ? 1 : -1) * Number(movement.amount);
                      return (
                        <tr key={movement.id} className="hover:bg-gray-50">
                          <td className="px-6 py-3 whitespace-nowrap text-sm text-gray-500">
                            {dateFormat.format(movement.transactionDate)}
                          </td>
                          <td className="px-6 py-3 text-sm text-gray-900">{movement.description || '-'}</td>
                          <td
                            className={`px-6 py-3 whitespace-nowrap text-sm font-semibold text-right ${signed >= 0 ? 'text-green-700' : 'text-red-700'}`}
                          >
                            {eur.format(signed)}
                          </td>
                          <td className="px-6 py-3 whitespace-nowrap text-sm text-gray-700 text-right">
                            {movement.balanceAfter !== null ? eur.format(Number(movement.balanceAfter)) : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
