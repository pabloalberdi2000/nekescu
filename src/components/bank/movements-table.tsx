'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { Pagination, paginate } from '@/components/ui/pagination';
import { MovementDocuments, DocumentOption } from '@/components/bank/movement-documents';
import { SendTbaiButton, TbaiProperty, TbaiTenant } from '@/components/bank/send-tbai-modal';

export interface MovementRow {
  id: string;
  date: string;
  description: string | null;
  type: 'credit' | 'debit';
  amount: string;
  balanceAfter: string | null;
  note: string | null;
  invoiceNotRequired: boolean;
  documents: DocumentOption[];
  invoice: LinkedInvoice | null;
}

export interface LinkedInvoice {
  id: string;
  type: 'issued' | 'received';
  number: string | null;
  series: string | null;
  concept: string | null;
  total: string;
}

export type InvoiceOption = LinkedInvoice & {
  issueDate: string;
  contactName: string | null;
  linked: boolean;
};

type Filter = 'all' | 'unlinked' | 'linked' | 'notRequired';

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const dateFormat = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC' });

function invoiceLabel(invoice: LinkedInvoice) {
  const number = [invoice.series, invoice.number].filter(Boolean).join('-');
  return number || invoice.concept || 'Sin número';
}

function NoteField({ id, initial }: { id: string; initial: string | null }) {
  const [value, setValue] = useState(initial ?? '');
  const [saved, setSaved] = useState(initial ?? '');

  const save = async () => {
    if (value === saved) return;
    const response = await fetch(`/api/bank-transactions/${id}/note`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: value }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      alert(body.error ?? 'Error al guardar la nota');
      setValue(saved);
      return;
    }
    setSaved(value);
  };

  return (
    <input
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
      maxLength={500}
      placeholder="Añadir nota"
      title={value || undefined}
      className="w-56 px-2 py-1 text-sm text-gray-900 border border-transparent hover:border-gray-300 focus:border-indigo-500 rounded-md focus:outline-none focus:ring-1 focus:ring-indigo-500"
    />
  );
}

export function MovementsTable({
  movements,
  invoices,
  allDocuments,
  tenants,
  properties,
  defaultSeries,
  defaultNumber,
}: {
  movements: MovementRow[];
  invoices: InvoiceOption[];
  allDocuments: DocumentOption[];
  tenants: TbaiTenant[];
  properties: TbaiProperty[];
  defaultSeries: string;
  defaultNumber: string;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>('all');
  const [linking, setLinking] = useState<MovementRow | null>(null);
  const [search, setSearch] = useState('');
  const [showAllTypes, setShowAllTypes] = useState(false);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);

  const linkedCount = movements.filter((movement) => movement.invoice).length;
  const notRequiredCount = movements.filter((movement) => !movement.invoice && movement.invoiceNotRequired).length;
  const unlinkedCount = movements.length - linkedCount - notRequiredCount;

  const visible = movements.filter((movement) => {
    if (filter === 'unlinked') return !movement.invoice && !movement.invoiceNotRequired;
    if (filter === 'linked') return Boolean(movement.invoice);
    if (filter === 'notRequired') return !movement.invoice && movement.invoiceNotRequired;
    return true;
  });

  const candidates = useMemo(() => {
    if (!linking) return [];
    const expectedType = linking.type === 'credit' ? 'issued' : 'received';
    const term = search.trim().toLowerCase();
    return invoices
      // Sólo facturas sin movimiento vinculado: una factura sólo puede tener un movimiento.
      .filter((invoice) => !invoice.linked)
      .filter((invoice) => showAllTypes || invoice.type === expectedType)
      .filter((invoice) => {
        if (!term) return true;
        return [invoice.number, invoice.series, invoice.concept, invoice.total]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(term));
      });
  }, [linking, invoices, search, showAllTypes]);

  const openLink = (movement: MovementRow) => {
    setLinking(movement);
    setSearch('');
    setShowAllTypes(false);
  };

  const link = async (invoice: InvoiceOption) => {
    if (!linking) return;
    setSaving(true);
    try {
      const response = await fetch(`/api/bank-transactions/${linking.id}/link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoiceId: invoice.id }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        alert(body.error ?? 'Error al vincular la factura');
        return;
      }
      setLinking(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const toggleNotRequired = async (movement: MovementRow) => {
    const response = await fetch(`/api/bank-transactions/${movement.id}/invoice-not-required`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: !movement.invoiceNotRequired }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      alert(body.error ?? 'Error al actualizar el movimiento');
      return;
    }
    router.refresh();
  };

  const unlink = async (movement: MovementRow) => {
    if (!confirm('¿Desvincular la factura de este movimiento?')) return;
    const response = await fetch(`/api/bank-transactions/${movement.id}/link`, { method: 'DELETE' });
    if (!response.ok) {
      alert('Error al desvincular la factura');
      return;
    }
    router.refresh();
  };

  const tabs: { value: Filter; label: string; count: number }[] = [
    { value: 'all', label: 'Todos', count: movements.length },
    { value: 'unlinked', label: 'Sin factura', count: unlinkedCount },
    { value: 'linked', label: 'Con factura', count: linkedCount },
    { value: 'notRequired', label: 'No requiere factura', count: notRequiredCount },
  ];

  return (
    <>
      <div className="flex gap-2 flex-wrap">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            onClick={() => setFilter(tab.value)}
            className={`px-4 py-2 rounded-full text-sm font-medium border transition-colors ${
              filter === tab.value
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
            }`}
          >
            {tab.label} ({tab.count})
          </button>
        ))}
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Fecha</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Concepto</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Importe</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Saldo</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Notas</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Documentos</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Factura</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {paginate(visible, page).map((movement) => {
                const signed = (movement.type === 'credit' ? 1 : -1) * Number(movement.amount);
                return (
                  <tr key={movement.id} className="hover:bg-gray-50">
                    <td className="px-6 py-3 whitespace-nowrap text-sm text-gray-500">
                      {dateFormat.format(new Date(movement.date))}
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
                    <td className="px-6 py-3 text-sm">
                      <NoteField key={movement.id} id={movement.id} initial={movement.note} />
                    </td>
                    <td className="px-6 py-3 text-sm">
                      <MovementDocuments movementId={movement.id} linked={movement.documents} allDocuments={allDocuments} />
                    </td>
                    <td className="px-6 py-3 whitespace-nowrap text-sm">
                      {movement.invoice ? (
                        <div className="flex w-80 items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p
                              className="truncate text-sm font-semibold text-gray-900"
                              title={`${invoiceLabel(movement.invoice)} · ${movement.invoice.type === 'issued' ? 'Emitida' : 'Recibida'}`}
                            >
                              {invoiceLabel(movement.invoice)}
                              <span className="ml-2 text-xs font-normal text-gray-500">
                                {movement.invoice.type === 'issued' ? 'Emitida' : 'Recibida'}
                              </span>
                            </p>
                            <p
                              className="truncate text-xs text-gray-500"
                              title={`${movement.invoice.concept || '-'} · ${eur.format(Number(movement.invoice.total))}`}
                            >
                              {movement.invoice.concept || '-'} · {eur.format(Number(movement.invoice.total))}
                            </p>
                          </div>
                          <button onClick={() => unlink(movement)} className="shrink-0 text-xs text-red-600 hover:underline">
                            Desvincular
                          </button>
                        </div>
                      ) : (
                        <div className="flex w-80 items-center justify-between gap-3">
                          {movement.invoiceNotRequired ? (
                            <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                              No requiere factura
                            </span>
                          ) : (
                            <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                              Sin factura
                            </span>
                          )}
                          <div className="flex shrink-0 items-center gap-3">
                            {!movement.invoiceNotRequired && (
                              <button onClick={() => openLink(movement)} className="text-xs text-indigo-600 hover:underline">
                                Vincular
                              </button>
                            )}
                            {movement.type === 'credit' && !movement.invoiceNotRequired && (
                              <SendTbaiButton
                                movement={{ id: movement.id, date: movement.date, amount: movement.amount, description: movement.description }}
                                tenants={tenants}
                                properties={properties}
                                defaultSeries={defaultSeries}
                                defaultNumber={defaultNumber}
                              />
                            )}
                            <button onClick={() => toggleNotRequired(movement)} className="text-xs text-gray-600 hover:underline">
                              {movement.invoiceNotRequired ? 'Quitar marca' : 'No requiere factura'}
                            </button>
                          </div>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pagination page={page} total={visible.length} onPageChange={setPage} />
      </div>

      {linking && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Vincular factura</h2>
                <p className="text-sm text-gray-600 mt-1">
                  {dateFormat.format(new Date(linking.date))} · {linking.description || 'Sin concepto'} ·{' '}
                  <span className={linking.type === 'credit' ? 'text-green-700' : 'text-red-700'}>
                    {eur.format((linking.type === 'credit' ? 1 : -1) * Number(linking.amount))}
                  </span>
                </p>
              </div>
              <button onClick={() => setLinking(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              <div className="flex gap-3 items-center">
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Buscar por número, concepto o importe"
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <label className="flex items-center gap-2 text-sm text-gray-700 whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={showAllTypes}
                    onChange={(event) => setShowAllTypes(event.target.checked)}
                  />
                  Mostrar todas
                </label>
              </div>

              {candidates.length === 0 ? (
                <p className="text-sm text-gray-600 bg-gray-50 rounded-md p-4">
                  No hay facturas {linking.type === 'credit' ? 'emitidas' : 'recibidas'} que coincidan. Créalas en
                  Facturación o pulsa &quot;Mostrar todas&quot;.
                </p>
              ) : (
                <ul className="divide-y divide-gray-200 border border-gray-200 rounded-md">
                  {candidates.map((invoice) => (
                    <li key={invoice.id} className="flex items-center justify-between p-4 hover:bg-gray-50">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{invoiceLabel(invoice)}</p>
                        <p className="text-sm text-gray-800">
                          {invoice.type === 'issued' ? 'Receptor' : 'Emisor'}: {invoice.contactName ?? 'Sin asignar'}
                        </p>
                        <p className="text-xs text-gray-500">
                          {invoice.concept || '-'} · {invoice.type === 'issued' ? 'Emitida' : 'Recibida'} ·{' '}
                          {dateFormat.format(new Date(invoice.issueDate))}
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-sm font-semibold text-gray-900">{eur.format(Number(invoice.total))}</span>
                        <button
                          disabled={saving}
                          onClick={() => link(invoice)}
                          className="px-3 py-1.5 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50"
                        >
                          Vincular
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
