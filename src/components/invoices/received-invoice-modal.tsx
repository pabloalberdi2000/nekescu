'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';

export interface ReceivedInvoiceDetail {
  id: string;
  series: string | null;
  invoiceNumber: string | null;
  issueDate: string;
  dueDate: string | null;
  concept: string | null;
  subtotal: string;
  vatAmount: string;
  total: string;
  status: string;
  supplierName: string | null;
  supplierNif: string | null;
  hasPdf: boolean;
}

const STATUSES: { value: string; label: string }[] = [
  { value: 'pending', label: 'Pendiente' },
  { value: 'paid', label: 'Pagada' },
  { value: 'sent', label: 'Enviada' },
  { value: 'overdue', label: 'Vencida' },
  { value: 'draft', label: 'Borrador' },
  { value: 'cancelled', label: 'Cancelada' },
];

const inputClass =
  'w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500';

export function ReceivedInvoiceModal({ invoice, onClose }: { invoice: ReceivedInvoiceDetail; onClose: () => void }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [series, setSeries] = useState(invoice.series ?? '');
  const [invoiceNumber, setInvoiceNumber] = useState(invoice.invoiceNumber ?? '');
  const [issueDate, setIssueDate] = useState(invoice.issueDate.slice(0, 10));
  const [dueDate, setDueDate] = useState(invoice.dueDate?.slice(0, 10) ?? '');
  const [concept, setConcept] = useState(invoice.concept ?? '');
  const [subtotal, setSubtotal] = useState(invoice.subtotal);
  const [vatAmount, setVatAmount] = useState(invoice.vatAmount);
  const [total, setTotal] = useState(invoice.total);
  const [status, setStatus] = useState(invoice.status);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch(`/api/invoices/${invoice.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'received',
          series: series || undefined,
          invoiceNumber: invoiceNumber || undefined,
          issueDate,
          dueDate: dueDate || undefined,
          concept: concept || undefined,
          subtotal,
          taxBase: subtotal,
          vatAmount,
          total,
          status,
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        alert(body.error ?? 'Error al guardar la factura');
        return;
      }
      onClose();
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Factura recibida</h2>
            <p className="text-sm text-gray-600">
              {invoice.supplierName ?? 'Sin proveedor'}
              {invoice.supplierNif && <span className="ml-2 text-gray-500">{invoice.supplierNif}</span>}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Serie</label>
              <input value={series} onChange={(e) => setSeries(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nº factura</label>
              <input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} className={inputClass} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Fecha de emisión *</label>
              <input type="date" required value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Vencimiento</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputClass} />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Concepto</label>
            <input value={concept} onChange={(e) => setConcept(e.target.value)} className={inputClass} />
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Base (€) *</label>
              <input type="number" step="0.01" required value={subtotal} onChange={(e) => setSubtotal(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">IVA (€)</label>
              <input type="number" step="0.01" value={vatAmount} onChange={(e) => setVatAmount(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Total (€) *</label>
              <input type="number" step="0.01" required value={total} onChange={(e) => setTotal(e.target.value)} className={inputClass} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Estado</label>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
                {STATUSES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              {invoice.hasPdf ? (
                <a href={`/api/invoices/${invoice.id}/pdf`} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline text-sm">
                  Ver PDF
                </a>
              ) : (
                <span className="text-sm text-gray-500">Sin PDF</span>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
