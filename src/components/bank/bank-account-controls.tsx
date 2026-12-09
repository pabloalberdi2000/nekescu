'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Edit, Plus, Trash2 } from 'lucide-react';
import { BankAccount } from '@/lib/db/schema';
import { BankAccountFormData } from '@/lib/validations/bank-account';
import { BankAccountForm } from '@/components/bank/bank-account-form';

async function readError(response: Response, fallback: string) {
  const body = await response.json().catch(() => ({}));
  return body.error ?? fallback;
}

export function NewAccountButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const handleCreate = async (data: BankAccountFormData) => {
    const response = await fetch('/api/bank-accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      alert(await readError(response, 'Error al crear la cuenta'));
      return;
    }

    setOpen(false);
    router.refresh();
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50"
      >
        <Plus className="w-4 h-4" />
        Nueva cuenta
      </button>
      {open && <BankAccountForm onSubmit={handleCreate} onCancel={() => setOpen(false)} />}
    </>
  );
}

export function AccountActions({ account }: { account: BankAccount }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);

  const handleUpdate = async (data: BankAccountFormData) => {
    const response = await fetch(`/api/bank-accounts/${account.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      alert(await readError(response, 'Error al actualizar la cuenta'));
      return;
    }

    setEditing(false);
    router.refresh();
  };

  const handleDelete = async () => {
    if (!confirm(`¿Eliminar la cuenta ${account.name}?`)) return;

    const response = await fetch(`/api/bank-accounts/${account.id}`, { method: 'DELETE' });
    if (!response.ok) {
      alert(await readError(response, 'Error al eliminar la cuenta'));
      return;
    }

    router.refresh();
  };

  return (
    <>
      <div className="flex items-center gap-3">
        <button onClick={() => setEditing(true)} className="text-indigo-600 hover:text-indigo-900" title="Editar">
          <Edit className="w-4 h-4" />
        </button>
        <button onClick={handleDelete} className="text-red-600 hover:text-red-900" title="Eliminar">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
      {editing && (
        <BankAccountForm account={account} onSubmit={handleUpdate} onCancel={() => setEditing(false)} />
      )}
    </>
  );
}
