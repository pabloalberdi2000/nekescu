'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Trash2 } from 'lucide-react';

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
const dateFormat = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' });
const monthFormat = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const monthLabel = (ym: string) => monthFormat.format(new Date(`${ym}-01T00:00:00Z`));
const inputClass = 'px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

const SOURCE_LABELS: Record<string, string> = {
  opening_balance: 'Apertura',
  invoice: 'Factura',
  bank_movement: 'Movimiento',
  mortgage_installment: 'Hipoteca',
  manual: 'Manual',
};

const SOURCE_STYLES: Record<string, string> = {
  opening_balance: 'bg-gray-100 text-gray-700',
  invoice: 'bg-blue-100 text-blue-800',
  bank_movement: 'bg-emerald-100 text-emerald-800',
  mortgage_installment: 'bg-violet-100 text-violet-800',
  manual: 'bg-amber-100 text-amber-800',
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
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('all');

  const months = Array.from(new Set(entries.map((entry) => entry.entryDate.slice(0, 7)))).sort().reverse();
  const [selectedMonth, setMonth] = useState('');
  const month = months.includes(selectedMonth) ? selectedMonth : (months[0] ?? '');
  const monthIndex = months.indexOf(month);

  const q = query.trim().toLowerCase();
  const searching = q.length > 0 || source !== 'all';
  const filtered = entries.filter(
    (entry) =>
      (searching || entry.entryDate.slice(0, 7) === month) &&
      (source === 'all' || entry.source === source) &&
      (!q ||
        entry.description.toLowerCase().includes(q) ||
        entry.lines.some((line) => line.accountCode.includes(q) || line.accountName.toLowerCase().includes(q)))
  );
  const sumDebit = filtered.reduce((sum, entry) => sum + entry.lines.reduce((s, l) => s + l.debit, 0), 0);
  const sumCredit = filtered.reduce((sum, entry) => sum + entry.lines.reduce((s, l) => s + l.credit, 0), 0);
  const sumsBalanced = Math.abs(sumDebit - sumCredit) < 0.005;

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

      <div className="flex items-center justify-between gap-4 bg-white rounded-lg border border-gray-200 px-4 py-3">
        <button
          onClick={() => setMonth(months[monthIndex + 1])}
          disabled={searching || monthIndex >= months.length - 1}
          className="px-3 py-1.5 text-sm rounded-md border border-gray-300 hover:bg-gray-50 disabled:opacity-40"
        >
          ← Anterior
        </button>
        <div className="flex flex-col items-center gap-1">
          <p className="font-semibold text-gray-900 capitalize">
            {searching ? 'Búsqueda en todos los meses' : month ? monthLabel(month) : 'Sin asientos'}
          </p>
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            disabled={searching}
            className={`${inputClass} py-1 text-xs`}
          >
            {months.map((ym) => (
              <option key={ym} value={ym}>
                {monthLabel(ym)} ({entries.filter((e) => e.entryDate.slice(0, 7) === ym).length})
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={() => setMonth(months[monthIndex - 1])}
          disabled={searching || monthIndex <= 0}
          className="px-3 py-1.5 text-sm rounded-md border border-gray-300 hover:bg-gray-50 disabled:opacity-40"
        >
          Siguiente →
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Stat label="Asientos" value={String(filtered.length)} />
        <Stat label="Total debe" value={eur.format(sumDebit)} />
        <Stat label="Total haber" value={eur.format(sumCredit)} />
        <Stat
          label="Cuadre"
          value={sumsBalanced ? 'Cuadra' : 'No cuadra'}
          tone={sumsBalanced ? 'text-green-700' : 'text-red-700'}
        />
      </div>

      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por descripción, cuenta o nombre de cuenta"
            className={`${inputClass} w-full pl-9 py-2`}
          />
        </div>
        <select value={source} onChange={(e) => setSource(e.target.value)} className={`${inputClass} py-2`}>
          <option value="all">Todos los orígenes</option>
          {Object.entries(SOURCE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-4">
        {filtered.length === 0 && <p className="text-center text-gray-500 py-12">No hay asientos con ese filtro</p>}
        {filtered.map((entry) => (
          <EntryCard key={entry.id} entry={entry} onDelete={() => remove(entry)} />
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 px-5 py-4">
      <p className="text-xs uppercase tracking-wider text-gray-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold ${tone ?? 'text-gray-900'}`}>{value}</p>
    </div>
  );
}

function EntryCard({ entry, onDelete }: { entry: JournalEntryRow; onDelete: () => void }) {
  const debit = entry.lines.reduce((sum, line) => sum + line.debit, 0);
  const credit = entry.lines.reduce((sum, line) => sum + line.credit, 0);
  const balanced = Math.abs(debit - credit) < 0.005;

  return (
    <article className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
      <header className="flex items-start justify-between gap-4 px-5 py-3 bg-gray-50 border-b border-gray-200">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <span>{dateFormat.format(new Date(entry.entryDate))}</span>
            <span className={`px-2 py-0.5 rounded-full font-medium ${SOURCE_STYLES[entry.source] ?? 'bg-gray-100 text-gray-700'}`}>
              {SOURCE_LABELS[entry.source] ?? entry.source}
            </span>
          </div>
          <p className="mt-1 font-medium text-gray-900 truncate">{entry.description}</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-sm font-semibold text-gray-900 whitespace-nowrap">{eur.format(debit)}</span>
          {entry.source === 'manual' && (
            <button onClick={onDelete} className="text-red-600 hover:text-red-900" title="Borrar asiento">
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      <table className="w-full text-sm">
        <tbody>
          {entry.lines.map((line) => (
            <tr key={line.id} className="border-t border-gray-100">
              <td className={`py-2 pr-4 ${line.credit ? 'pl-12' : 'pl-5'}`}>
                <span className="font-mono text-gray-700">{line.accountCode}</span>
                <span className="ml-3 text-gray-600">{line.accountName}</span>
              </td>
              <td className="py-2 px-3 w-36 text-right whitespace-nowrap text-gray-900">{line.debit ? eur.format(line.debit) : ''}</td>
              <td className="py-2 px-5 w-36 text-right whitespace-nowrap text-gray-900">{line.credit ? eur.format(line.credit) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <footer className="flex justify-end gap-6 px-5 py-2 text-xs border-t border-gray-200 bg-gray-50">
        <span className="text-gray-500">Debe {eur.format(debit)}</span>
        <span className="text-gray-500">Haber {eur.format(credit)}</span>
        <span className={balanced ? 'text-green-700 font-medium' : 'text-red-700 font-medium'}>
          {balanced ? 'Cuadra' : 'No cuadra'}
        </span>
      </footer>
    </article>
  );
}
