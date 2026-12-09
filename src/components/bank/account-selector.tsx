'use client';

import { useRouter } from 'next/navigation';

interface AccountOption {
  id: string;
  name: string;
  bankName: string | null;
  iban: string;
}

export function AccountSelector({ accounts, selectedId }: { accounts: AccountOption[]; selectedId?: string }) {
  const router = useRouter();

  return (
    <select
      value={selectedId ?? ''}
      onChange={(event) => router.push(`/dashboard/tesoreria/movimientos?account=${event.target.value}`)}
      className="px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 shadow-sm min-w-72 focus:outline-none focus:ring-2 focus:ring-indigo-500"
    >
      <option value="" disabled>
        Selecciona una cuenta
      </option>
      {accounts.map((account) => (
        <option key={account.id} value={account.id}>
          {account.name} ({account.bankName ?? 'Banco'} · •••• {account.iban.slice(-4)})
        </option>
      ))}
    </select>
  );
}
