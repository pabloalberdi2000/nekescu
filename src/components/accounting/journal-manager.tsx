'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2 } from 'lucide-react';

export interface JournalLineRow {
  id: string;
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
}

export interface JournalEntryRow {
  id: string;
  entryDate: string;
  description: string;
  source: string;
  lines: JournalLineRow[];
}

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const dateFormat = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC' });
const inputClass = 'px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

const SOURCE_LABELS: Record<string, string> = {
  opening_balance: 'Apertura',
  invoice: 'Factura',
  bank_movement: 'Movimiento',
  manual: 'Manual',
};

interface DraftLine {
  accountCode: string;
  accountName: string;
  debit: string;
  credit: string;
}

const emptyLine = (): DraftLine => ({ accountCode: '', accountName: '', debit: '', credit: '' });

export function JournalManager({ entries }: { entries: JournalEntryRow[] }) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([emptyLine(), emptyLine()]);

  const totalDebit = lines.reduce((sum, line) => sum + (Number(line.debit) || 0), 0);
  const totalCredit = lines.reduce((sum, line) => sum + (Number(line.credit) || 0), 0);
  const balanced = Math.abs(totalDebit - totalCredit) < 0.005 && totalDebit > 0;

  const updateLine = (index: number, patch: Partial<DraftLine>) => {
    setLines((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  };

  const save = async () => {
    setSaving(true);
    try {
      const response = await fetch('/api/journal-entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entryDate,
          description,
          lines: lines.map((line) => ({
            accountCode: line.accountCode,
            accountName: line.accountName,
            debit: Number(line.debit) || 0,
            credit: Number(line.credit) || 0,
          })),
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        alert(body.error ?? 'Error al guardar el asiento');
        return;
      }
      setShowForm(false);
      setDescription('');
      setLines([emptyLine(), emptyLine()]);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const remove = async (entry: JournalEntryRow) => {
    if (!confirm('¿Borrar este asiento manual?')) return;
    const response = await fetch(`/api/journal-entries/${entry.id}`, { method: 'DELETE' });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      alert(body.error ?? 'Error al borrar el asiento');
      return;
    }
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button
          onClick={() => setShowForm((value) => !value)}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
        >
          <Plus className="w-4 h-4" />
          Nuevo asiento manual
        </button>
      </div>

      {showForm && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-4">
          <div className="grid grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Fecha</label>
              <input type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} className={`${inputClass} w-full`} />
            </div>
            <div className="col-span-3">
              <label className="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
              <input value={description} onChange={(e) => setDescription(e.target.value)} className={`${inputClass} w-full`} />
            </div>
          </div>

          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500">
                <th className="py-1 w-32">Cuenta</th>
                <th className="py-1">Nombre</th>
                <th className="py-1 w-36 text-right">Debe</th>
                <th className="py-1 w-36 text-right">Haber</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => (
                <tr key={index}>
                  <td className="py-1 pr-2">
                    <input value={line.accountCode} onChange={(e) => updateLine(index, { accountCode: e.target.value })} className={`${inputClass} w-full`} />
                  </td>
                  <td className="py-1 pr-2">
                    <input value={line.accountName} onChange={(e) => updateLine(index, { accountName: e.target.value })} className={`${inputClass} w-full`} />
                  </td>
                  <td className="py-1 pr-2">
                    <input type="number" step="0.01" min="0" value={line.debit} onChange={(e) => updateLine(index, { debit: e.target.value, credit: '' })} className={`${inputClass} w-full text-right`} />
                  </td>
                  <td className="py-1">
                    <input type="number" step="0.01" min="0" value={line.credit} onChange={(e) => updateLine(index, { credit: e.target.value, debit: '' })} className={`${inputClass} w-full text-right`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex items-center justify-between">
            <button onClick={() => setLines((current) => [...current, emptyLine()])} className="text-sm text-indigo-600 hover:underline">
              + Añadir línea
            </button>
            <div className="flex items-center gap-6 text-sm">
              <span>Debe {eur.format(totalDebit)}</span>
              <span>Haber {eur.format(totalCredit)}</span>
              <span className={balanced ? 'text-green-700 font-medium' : 'text-red-700 font-medium'}>
                {balanced ? 'Cuadra' : 'No cuadra'}
              </span>
              <button
                onClick={save}
                disabled={!balanced || !description || saving}
                className="px-4 py-2 text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving ? 'Guardando...' : 'Guardar asiento'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50">
            <tr className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              <th className="px-6 py-3">Fecha</th>
              <th className="px-6 py-3">Cuenta</th>
              <th className="px-6 py-3">Descripción</th>
              <th className="px-6 py-3 text-right">Debe</th>
              <th className="px-6 py-3 text-right">Haber</th>
              <th className="px-6 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <EntryRows key={entry.id} entry={entry} onDelete={() => remove(entry)} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function EntryRows({ entry, onDelete }: { entry: JournalEntryRow; onDelete: () => void }) {
  return (
    <>
      {entry.lines.map((line, index) => (
        <tr key={line.id} className={`border-t border-gray-100 ${index === 0 ? 'bg-gray-50/50' : ''}`}>
          <td className="px-6 py-1.5 whitespace-nowrap text-gray-500">
            {index === 0 ? dateFormat.format(new Date(entry.entryDate)) : ''}
          </td>
          <td className="px-6 py-1.5 whitespace-nowrap">
            <span className="font-mono text-gray-700">{line.accountCode}</span>{' '}
            <span className="text-gray-600">{line.accountName}</span>
          </td>
          <td className="px-6 py-1.5 text-gray-900">
            {index === 0 ? (
              <>
                {entry.description}
                <span className="ml-2 text-xs text-gray-400">{SOURCE_LABELS[entry.source] ?? entry.source}</span>
              </>
            ) : null}
          </td>
          <td className="px-6 py-1.5 text-right whitespace-nowrap">{line.debit ? eur.format(line.debit) : ''}</td>
          <td className="px-6 py-1.5 text-right whitespace-nowrap">{line.credit ? eur.format(line.credit) : ''}</td>
          <td className="px-6 py-1.5 text-right">
            {index === 0 && entry.source === 'manual' && (
              <button onClick={onDelete} className="text-red-600 hover:text-red-900" title="Borrar asiento">
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </td>
        </tr>
      ))}
    </>
  );
}
