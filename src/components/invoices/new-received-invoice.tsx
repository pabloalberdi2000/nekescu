'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { InvoiceForm } from '@/components/invoices/invoice-form';
import { InvoiceFormData } from '@/lib/validations/invoice';
import { Contact, Property } from '@/lib/db/schema';

// Botón "Nueva factura recibida": abre el mismo formulario que las emitidas, pero con proveedor.
export function NewReceivedInvoice({
  companyId,
  suppliers,
  properties,
}: {
  companyId: string;
  suppliers: Contact[];
  properties: Property[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const handleSubmit = async (data: InvoiceFormData, pdf?: File) => {
    const response = await fetch('/api/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, companyId, type: 'received' }),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      alert(error.error ?? 'Error al guardar la factura');
      return;
    }
    const saved = await response.json();
    if (pdf) {
      const body = new FormData();
      body.append('file', pdf);
      const pdfResponse = await fetch(`/api/invoices/${saved.id}/pdf`, { method: 'POST', body });
      if (!pdfResponse.ok) {
        const error = await pdfResponse.json().catch(() => ({}));
        alert(`La factura se guardó, pero el PDF no: ${error.error ?? 'error desconocido'}`);
      }
    }
    setOpen(false);
    router.refresh();
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
      >
        <Plus className="w-4 h-4" />
        Nueva factura recibida
      </button>
      {open && (
        <InvoiceForm
          companyId={companyId}
          type="received"
          tenants={suppliers}
          properties={properties}
          onSubmit={handleSubmit}
          onCancel={() => setOpen(false)}
        />
      )}
    </>
  );
}
