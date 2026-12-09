'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, X } from 'lucide-react';

interface ImportSummary {
  added: number;
  duplicates: number;
  mismatches: number;
  balance: string;
}

export function StatementUpload({ accountId }: { accountId?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const close = () => {
    setOpen(false);
    setMessage(null);
  };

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
      const incidents =
        summary.mismatches > 0 ? ` ${summary.mismatches} saldo(s) del fichero no cuadran con el cálculo.` : '';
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
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white font-medium rounded-md shadow-sm hover:bg-indigo-700 transition-colors"
      >
        <Upload className="w-4 h-4" />
        Importar movimientos
      </button>

      {open && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">Importar movimientos</h2>
              <button type="button" onClick={close} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            {accountId ? (
              <p className="text-sm text-gray-600">
                Sube el extracto en formato .xlsx. Los movimientos repetidos no se duplican.
              </p>
            ) : (
              <p className="text-sm bg-amber-50 text-amber-800 rounded-md p-3">
                Selecciona una cuenta antes de importar movimientos.
              </p>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <input
                name="file"
                type="file"
                accept=".xlsx"
                required
                disabled={!accountId || loading}
                className="block w-full text-sm text-gray-700 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200 disabled:opacity-50"
              />
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={close}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
                >
                  Cerrar
                </button>
                <button
                  type="submit"
                  disabled={!accountId || loading}
                  className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50"
                >
                  {loading ? 'Importando...' : 'Importar'}
                </button>
              </div>
            </form>

            {message && (
              <p className={`text-sm rounded-md p-3 ${message.type === 'ok' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                {message.text}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
