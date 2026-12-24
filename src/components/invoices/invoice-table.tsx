'use client';

import { useState } from 'react';
import { Invoice } from '@/lib/db/schema';
import { Trash2, Edit, Eye } from 'lucide-react';
import { Pagination, paginate } from '@/components/ui/pagination';
import { RowActions } from '@/components/ui/row-actions';

interface InvoiceTableProps {
  invoices: Invoice[];
  contactNames?: Record<string, string>;
  onEdit?: (invoice: Invoice) => void;
  onDelete?: (id: string) => void;
  onView?: (invoice: Invoice) => void;
}

export interface IssuedInvoiceRow {
  id: string;
  issueDate: string;
  series: string | null;
  invoiceNumber: string | null;
  number: string;
  tenantName: string | null;
  concept: string | null;
  total: string;
  movementDate: string | null;
  movementAmount: number | null;
  hasPdf: boolean;
  invoice: Invoice;
}

export function InvoiceTable({
  invoices,
  contactNames = {},
  onEdit,
  onDelete,
  onView,
}: InvoiceTableProps) {
  const [page, setPage] = useState(1);
  const [tenant, setTenant] = useState('all');


  const rows: IssuedInvoiceRow[] = invoices.map((invoice) => ({
    id: invoice.id,
    issueDate: new Date(invoice.issueDate).toISOString(),
    series: invoice.series,
    invoiceNumber: invoice.invoiceNumber,
    number: [invoice.series, invoice.invoiceNumber].filter(Boolean).join('-') || '-',
    tenantName: (invoice.contactId && contactNames[invoice.contactId]) || null,
    concept: invoice.concept || invoice.description || null,
    total: invoice.total ?? '0.00',
    movementDate: (invoice as Invoice & { movementDate?: string | null }).movementDate ?? null,
    movementAmount: (invoice as Invoice & { movementAmount?: number | null }).movementAmount ?? null,
    hasPdf: Boolean(invoice.pdfPath),
    invoice,
  }));

  const tenants = Array.from(
    new Map(rows.filter((row) => row.tenantName).map((row) => [row.invoice.contactId as string, row.tenantName as string]))
  ).sort((a, b) => a[1].localeCompare(b[1]));

  const filtered = tenant === 'all' ? rows : rows.filter((row) => row.invoice.contactId === tenant);

  if (invoices.length === 0) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
        <h3 className="text-lg font-semibold text-gray-900 mb-2">No hay facturas</h3>
        <p className="text-gray-600">Crea tu primera factura para comenzar</p>
      </div>
    );
  }

  const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
  const dateFormat = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC' });

  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-200 bg-gray-50">
        <label className="text-sm font-medium text-gray-700">Inquilino</label>
        <select
          value={tenant}
          onChange={(event) => {
            setTenant(event.target.value);
            setPage(1);
          }}
          className="px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 shadow-sm min-w-56 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="all">Todos ({rows.length})</option>
          {tenants.map(([key, name]) => (
            <option key={key} value={key}>
              {name} ({rows.filter((row) => row.invoice.contactId === key).length})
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
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Receptor</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Concepto</th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Movimiento</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PDF</th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {paginate(filtered, page).map((row) => (
              <tr
                key={row.id}
                className={`hover:bg-gray-50 ${onEdit ? 'cursor-pointer' : ''}`}
                onClick={() => onEdit?.(row.invoice)}
              >
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  {dateFormat.format(new Date(row.issueDate))}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{row.number}</td>
                <td className="px-6 py-4 text-sm text-gray-900">{row.tenantName ?? '-'}</td>
                <td className="px-6 py-4 text-sm text-gray-700">{row.concept ?? '-'}</td>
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
                <td className="px-6 py-4 whitespace-nowrap text-sm" onClick={(e) => e.stopPropagation()}>
                  {row.hasPdf ? (
                    <a href={`/api/invoices/${row.id}/pdf`} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">
                      Ver PDF
                    </a>
                  ) : (
                    '-'
                  )}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-right">
                  <RowActions
                    label="Factura emitida"
                    onEdit={() => onEdit?.(row.invoice)}
                    onDelete={() => onDelete?.(row.id)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} total={filtered.length} onPageChange={setPage} />
    </div>
  );
}
