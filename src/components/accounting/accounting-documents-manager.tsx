'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2, Upload } from 'lucide-react';

export interface AccountingDocumentRow {
  id: string;
  fiscalYear: number;
  kind: string;
  fileName: string;
  createdAt: string | null;
}

const KIND_LABELS: Record<string, string> = { balance: 'Balance', pyg: 'PyG' };
const dateTime = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'short' });
const inputClass =
  'px-3 py-2 border border-gray-300 rounded-md bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

export function AccountingDocumentsManager({
  documents,
  defaultYear,
}: {
  documents: AccountingDocumentRow[];
  defaultYear: number;
}) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [year, setYear] = useState(defaultYear - 1);
  const [kind, setKind] = useState('balance');

  const handleUpload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const file = (form.elements.namedItem('file') as HTMLInputElement).files?.[0];
    if (!file) return;

    const body = new FormData();
    body.append('file', file);
    body.append('kind', kind);
    body.append('year', String(year));

    setUploading(true);
    try {
      const response = await fetch('/api/accounting-documents', { method: 'POST', body });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        alert(error.error ?? 'Error al subir el documento');
        return;
      }
      form.reset();
      router.refresh();
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (document: AccountingDocumentRow) => {
    if (!confirm(`¿Borrar "${document.fileName}"?`)) return;
    const response = await fetch(`/api/accounting-documents/${document.id}`, { method: 'DELETE' });
    if (!response.ok) {
      alert('Error al borrar el documento');
      return;
    }
    router.refresh();
  };

  const years = Array.from(new Set(documents.map((doc) => doc.fiscalYear))).sort((a, b) => b - a);

  return (
    <div className="space-y-6">
      <form onSubmit={handleUpload} className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Ejercicio</label>
          <input
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className={`${inputClass} w-28`}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Tipo</label>
          <select value={kind} onChange={(e) => setKind(e.target.value)} className={inputClass}>
            <option value="balance">Balance</option>
            <option value="pyg">Cuenta de pérdidas y ganancias</option>
          </select>
        </div>
        <div className="flex-1 min-w-64">
          <label className="block text-sm font-medium text-gray-700 mb-1">Fichero (PDF, XLSX, XLS o CSV)</label>
          <input
            name="file"
            type="file"
            accept=".pdf,.xlsx,.xls,.csv"
            required
            className="block w-full text-sm text-gray-700 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200"
          />
        </div>
        <button
          type="submit"
          disabled={uploading}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50"
        >
          <Upload className="w-4 h-4" />
          {uploading ? 'Subiendo...' : 'Subir'}
        </button>
      </form>

      {documents.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <p className="text-gray-600">Todavía no hay balances ni PyG subidos</p>
        </div>
      ) : (
        years.map((fiscalYear) => (
          <section key={fiscalYear} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <h2 className="px-6 py-3 bg-gray-50 border-b border-gray-200 text-sm font-semibold text-gray-700">
              Ejercicio {fiscalYear}
            </h2>
            <ul className="divide-y divide-gray-200">
              {documents
                .filter((doc) => doc.fiscalYear === fiscalYear)
                .map((doc) => (
                  <li key={doc.id} className="flex items-center justify-between px-6 py-3">
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        <span className="inline-flex px-2 py-0.5 mr-2 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
                          {KIND_LABELS[doc.kind] ?? doc.kind}
                        </span>
                        {doc.fileName}
                      </p>
                      <p className="text-xs text-gray-500">
                        {doc.createdAt ? dateTime.format(new Date(doc.createdAt)) : '-'}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <a
                        href={`/api/accounting-documents/${doc.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm text-indigo-600 hover:underline"
                      >
                        Abrir
                      </a>
                      <button onClick={() => handleDelete(doc)} className="text-red-600 hover:text-red-900" title="Borrar">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
