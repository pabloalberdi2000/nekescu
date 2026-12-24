'use client';

import { useState } from 'react';
import { Pagination, paginate } from '@/components/ui/pagination';
import { ReceivedInvoiceModal } from '@/components/invoices/received-invoice-modal';
import { RowActions } from '@/components/ui/row-actions';
import { useRouter } from 'next/navigation';

export interface ReceivedInvoiceRow {
  id: string;
  issueDate: string;
  series: string | null;
  invoiceNumber: string | null;
  dueDate: string | null;
  subtotal: string;
  vatAmount: string;
  status: string;
  number: string;
  supplierName: string | null;
  supplierNif: string | null;
  concept: string | null;
  total: string;
  movementDate: string | null;
  movementAmount: number | null;
  hasPdf: boolean;
}

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const dateFormat = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC' });

const supplierKey = (row: ReceivedInvoiceRow) => row.supplierNif ?? row.supplierName ?? '';

export function ReceivedInvoicesTable({ rows }: { rows: ReceivedInvoiceRow[] }) {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [supplier, setSupplier] = useState('all');
  const [selected, setSelected] = useState<ReceivedInvoiceRow | null>(null);

  const suppliers = Array.from(new Map(rows.map((row) => [supplierKey(row), row.supplierName ?? row.supplierNif ?? '-'])))
    .filter(([key]) => key !== '')
    .sort((a, b) => a[1].localeCompare(b[1]));

  const filtered = supplier === 'all' ? rows : rows.filter((row) => supplierKey(row) === supplier);

  const remove = async (id: string) => {
    const response = await fetch(`/api/invoices/${id}`, { method: 'DELETE' });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      alert(body.error ?? 'Error al borrar la factura');
      return;
    }
    router.refresh();
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-200 bg-gray-50">
        <label className="text-sm font-medium text-gray-700">Proveedor</label>
        <select
          value={supplier}
          onChange={(event) => {
            setSupplier(event.target.value);
            setPage(1);
          }}
          className="px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 shadow-sm min-w-56 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="all">Todos ({rows.length})</option>
          {suppliers.map(([key, name]) => (
            <option key={key} value={key}>
              {name} ({rows.filter((row) => supplierKey(row) === key).length})
            </option>
          ))}
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Fecha</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nº factura</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Proveedor</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Concepto</th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Movimiento</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PDF</th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {paginate(filtered, page).map((row) => (
              <tr key={row.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => setSelected(row)}>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  {dateFormat.format(new Date(row.issueDate))}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{row.number || '-'}</td>
                <td className="px-6 py-4 text-sm text-gray-900">
                  {row.supplierName ?? '-'}
                  {row.supplierNif && <span className="block text-xs text-gray-500">{row.supplierNif}</span>}
                </td>
                <td className="px-6 py-4 text-sm text-gray-700">{row.concept || '-'}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-gray-900 text-right">
                  {eur.format(Number(row.total))}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm">
                  {row.movementDate ? (
                    <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">
                      {dateFormat.format(new Date(row.movementDate))} · {eur.format(row.movementAmount ?? 0)}
                    </span>
                  ) : (
                    <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                      Sin movimiento
                    </span>
                  )}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm">
                  {row.hasPdf ? (
                    <a href={`/api/invoices/${row.id}/pdf`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-indigo-600 hover:underline">
                      Ver PDF
                    </a>
                  ) : (
                    '-'
                  )}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-right">
                  <RowActions
                    label="Factura recibida"
                    onEdit={() => setSelected(row)}
                    onDelete={() => remove(row.id)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} total={filtered.length} onPageChange={setPage} />
      {selected && <ReceivedInvoiceModal invoice={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
