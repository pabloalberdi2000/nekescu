'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2, Upload } from 'lucide-react';

export interface MortgageRow {
  id: string;
  name: string;
  loanNumber: string | null;
  propertyName: string | null;
  accountCode: string;
  accountName: string;
  fileName: string | null;
  hasFile: boolean;
}

export interface PropertyOption {
  id: string;
  name: string;
}

const inputClass =
  'px-3 py-2 border border-gray-300 rounded-md bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

export function MortgagesManager({ mortgages, properties }: { mortgages: MortgageRow[]; properties: PropertyOption[] }) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);

    setUploading(true);
    try {
      const response = await fetch('/api/mortgages', { method: 'POST', body });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        alert(error.error ?? 'Error al guardar la hipoteca');
        return;
      }
      form.reset();
      router.refresh();
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (mortgage: MortgageRow) => {
    if (!confirm(`¿Borrar la hipoteca "${mortgage.name}" y su cuadro de amortización?`)) return;
    const response = await fetch(`/api/mortgages/${mortgage.id}`, { method: 'DELETE' });
    if (!response.ok) {
      alert('Error al borrar la hipoteca');
      return;
    }
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nombre *</label>
          <input name="name" required placeholder="Hipoteca Av. Nuestra Señora de las Guías" className={`${inputClass} w-full`} />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nº de préstamo</label>
          <input name="loanNumber" placeholder="510073813" className={`${inputClass} w-full`} />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Piso</label>
          <select name="propertyId" className={`${inputClass} w-full`}>
            <option value="">Sin asignar</option>
            {properties.map((property) => (
              <option key={property.id} value={property.id}>
                {property.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Cuenta</label>
            <input name="accountCode" required defaultValue="16350007" className={`${inputClass} w-full`} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nombre de cuenta</label>
            <input name="accountName" required defaultValue="Hipoteca - Av. Nuestra Señora de las Guías" className={`${inputClass} w-full`} />
          </div>
        </div>
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-1">Cuadro de amortización (PDF, XLSX, XLS o CSV)</label>
          <input
            name="file"
            type="file"
            accept=".pdf,.xlsx,.xls,.csv"
            className="block w-full text-sm text-gray-700 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200"
          />
        </div>
        <div className="md:col-span-2 flex justify-end">
          <button
            type="submit"
            disabled={uploading}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            {uploading ? 'Guardando...' : 'Guardar hipoteca'}
          </button>
        </div>
      </form>

      {mortgages.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <p className="text-gray-600">Todavía no hay hipotecas registradas</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50">
              <tr className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                <th className="px-6 py-3">Hipoteca</th>
                <th className="px-6 py-3">Piso</th>
                <th className="px-6 py-3">Cuenta</th>
                <th className="px-6 py-3">Cuadro</th>
                <th className="px-6 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {mortgages.map((mortgage) => (
                <tr key={mortgage.id}>
                  <td className="px-6 py-3">
                    <p className="font-medium text-gray-900">{mortgage.name}</p>
                    {mortgage.loanNumber && <p className="text-xs text-gray-500">Préstamo {mortgage.loanNumber}</p>}
                  </td>
                  <td className="px-6 py-3 text-gray-700">{mortgage.propertyName ?? '-'}</td>
                  <td className="px-6 py-3 font-mono text-gray-600">
                    {mortgage.accountCode} <span className="font-sans text-gray-500">{mortgage.accountName}</span>
                  </td>
                  <td className="px-6 py-3">
                    {mortgage.hasFile ? (
                      <a href={`/api/mortgages/${mortgage.id}`} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">
                        {mortgage.fileName ?? 'Abrir'}
                      </a>
                    ) : (
                      <span className="text-gray-400">Sin fichero</span>
                    )}
                  </td>
                  <td className="px-6 py-3 text-right">
                    <button onClick={() => handleDelete(mortgage)} className="text-red-600 hover:text-red-900" title="Borrar">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
