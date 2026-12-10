'use client';

import { useState } from 'react';
import { Invoice } from '@/lib/db/schema';
import { Trash2, Edit, Eye } from 'lucide-react';
import { Pagination, paginate } from '@/components/ui/pagination';

interface InvoiceTableProps {
  invoices: Invoice[];
  contactNames?: Record<string, string>;
  onSendTbai?: (invoice: Invoice) => void;
  onEdit?: (invoice: Invoice) => void;
  onDelete?: (id: string) => void;
  onView?: (invoice: Invoice) => void;
}

export function InvoiceTable({ invoices, contactNames = {}, onSendTbai, onEdit, onDelete, onView }: InvoiceTableProps) {
  const [page, setPage] = useState(1);

  const formatCurrency = (value: string | number | null) => {
    if (!value) return '0,00 €';
    const num = typeof value === 'string' ? parseFloat(value) : value;
    return new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency: 'EUR',
    }).format(num);
  };

  const formatDate = (date: Date | string | null) => {
    if (!date) return '-';
    return new Date(date).toLocaleDateString('es-ES');
  };

  const getStatusBadge = (status: string) => {
    const statusConfig = {
      draft: { label: 'Borrador', className: 'bg-gray-100 text-gray-700' },
      pending: { label: 'Pendiente', className: 'bg-yellow-100 text-yellow-700' },
      sent: { label: 'Enviada', className: 'bg-blue-100 text-blue-700' },
      paid: { label: 'Pagada', className: 'bg-green-100 text-green-700' },
      overdue: { label: 'Vencida', className: 'bg-red-100 text-red-700' },
      cancelled: { label: 'Cancelada', className: 'bg-gray-100 text-gray-500' },
    };

    const config = statusConfig[status as keyof typeof statusConfig] || statusConfig.draft;

    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${config.className}`}>
        {config.label}
      </span>
    );
  };

  if (invoices.length === 0) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
        <h3 className="text-lg font-semibold text-gray-900 mb-2">
          No hay facturas
        </h3>
        <p className="text-gray-600">
          Crea tu primera factura para comenzar
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Número
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Fecha
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Inquilino
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Concepto
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Estado
              </th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                Total
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                PDF
              </th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {paginate(invoices, page).map((invoice) => (
              <tr
                key={invoice.id}
                className={`hover:bg-gray-50 ${onEdit ? 'cursor-pointer' : ''}`}
                onClick={() => onEdit?.(invoice)}
              >
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                  {[invoice.series, invoice.invoiceNumber].filter(Boolean).join('-') || '-'}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  {formatDate(invoice.issueDate)}
                </td>
                <td className="px-6 py-4 text-sm text-gray-900">
                  {(invoice.contactId && contactNames[invoice.contactId]) || '-'}
                </td>
                <td className="px-6 py-4 text-sm text-gray-900">
                  {invoice.concept || invoice.description || '-'}
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  {getStatusBadge(invoice.status || 'draft')}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-gray-900 text-right">
                  {formatCurrency(invoice.total)}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm" onClick={(e) => e.stopPropagation()}>
                  {invoice.pdfPath ? (
                    <a href={`/api/invoices/${invoice.id}/pdf`} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">
                      Ver PDF
                    </a>
                  ) : (
                    '-'
                  )}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-end gap-2">
                    {onSendTbai && invoice.type === 'issued' && !invoice.b2brouterInvoiceId && (
                      <button
                        onClick={() => onSendTbai(invoice)}
                        className="px-2.5 py-1 text-xs font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700"
                      >
                        Enviar a TicketBAI
                      </button>
                    )}
                    {invoice.b2brouterInvoiceId && (
                      <span className="text-xs font-medium text-green-700">TicketBAI</span>
                    )}
                    {onView && (
                      <button
                        onClick={() => onView(invoice)}
                        className="text-blue-600 hover:text-blue-900"
                        title="Ver detalle"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    )}
                    {onEdit && (
                      <button
                        onClick={() => onEdit(invoice)}
                        className="text-indigo-600 hover:text-indigo-900"
                        title="Editar"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                    )}
                    {onDelete && (
                      <button
                        onClick={() => {
                          if (confirm('¿Estás seguro de que quieres eliminar esta factura?')) {
                            onDelete(invoice.id);
                          }
                        }}
                        className="text-red-600 hover:text-red-900"
                        title="Eliminar"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} total={invoices.length} onPageChange={setPage} />
    </div>
  );
}
