'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Upload } from 'lucide-react';

interface ImportSummary {
  added: number;
  duplicates: number;
  mismatches: number;
  balance: string;
}

export function StatementUpload({ accountId }: { accountId?: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const file = (form.elements.namedItem('file') as HTMLInputElement).files?.[0];
    if (!file || !accountId) return;

    setLoading(true);
    setMessage(null);

    const body = new FormData();
    body.append('file', file);

    try {
      const response = await fetch(`/api/bank-accounts/${accountId}/import`, { method: 'POST', body });
      const data = await response.json();

      if (!response.ok) {
        setMessage({ type: 'error', text: data.error ?? 'Error al importar el fichero' });
        return;
      }

      const summary = data as ImportSummary;
      const incidents = summary.mismatches > 0 ? ` ${summary.mismatches} saldo(s) del fichero no cuadran con el cálculo.` : '';
      setMessage({
        type: 'ok',
        text: `Añadidos ${summary.added} movimientos, ${summary.duplicates} repetidos omitidos. Saldo actual: ${summary.balance} €.${incidents}`,
      });
      form.reset();
      router.refresh();
    } catch {
      setMessage({ type: 'error', text: 'Error de red al importar el fichero' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">Importar movimientos</h2>
        <p className="text-sm text-gray-600">
          Sube el extracto en formato .xlsx. Los movimientos repetidos no se duplican.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
        <input
          name="file"
          type="file"
          accept=".xlsx"
          required
          disabled={!accountId || loading}
          className="text-sm text-gray-700 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!accountId || loading}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50"
        >
          <Upload className="w-4 h-4" />
          {loading ? 'Importando...' : 'Importar'}
        </button>
      </form>

      {message && (
        <p className={`text-sm rounded-md p-3 ${message.type === 'ok' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
