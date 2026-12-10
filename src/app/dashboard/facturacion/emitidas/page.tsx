'use client';

import { useState, useEffect } from 'react';
import { Invoice, Contact, Property } from '@/lib/db/schema';
import { InvoiceTable } from '@/components/invoices/invoice-table';
import { InvoiceForm } from '@/components/invoices/invoice-form';
import { TenantForm } from '@/components/tenants/tenant-form';
import { InvoiceFormData } from '@/lib/validations/invoice';
import { TenantFormData } from '@/lib/validations/contact';
import { Plus } from 'lucide-react';

const DEFAULT_COMPANY_ID = process.env.NEXT_PUBLIC_DEFAULT_COMPANY_ID || '00000000-0000-0000-0000-000000000001';

export default function FacturasEmitidasPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [tenants, setTenants] = useState<Contact[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showTenantForm, setShowTenantForm] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | undefined>();
  const [tenantFilter, setTenantFilter] = useState('all');
  const [propertyFilter, setPropertyFilter] = useState('all');

  const fetchInvoices = async () => {
    try {
      const response = await fetch(`/api/invoices?type=issued&companyId=${DEFAULT_COMPANY_ID}`);
      if (response.ok) {
        const data = await response.json();
        setInvoices(data);
      }
    } catch (error) {
      console.error('Error fetching invoices:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchTenants = async () => {
    try {
      const response = await fetch(`/api/contacts?type=tenant&companyId=${DEFAULT_COMPANY_ID}`);
      if (response.ok) {
        const data = await response.json();
        setTenants(data);
      }
    } catch (error) {
      console.error('Error fetching tenants:', error);
    }
  };

  const fetchProperties = async () => {
    try {
      const response = await fetch(`/api/properties?companyId=${DEFAULT_COMPANY_ID}`);
      if (response.ok) {
        const data = await response.json();
        setProperties(data);
      }
    } catch (error) {
      console.error('Error fetching properties:', error);
    }
  };

  useEffect(() => {
    fetchInvoices();
    fetchTenants();
    fetchProperties();
  }, []);

  const handleCreate = () => {
    setEditingInvoice(undefined);
    setShowForm(true);
  };

  const handleEdit = (invoice: Invoice) => {
    setEditingInvoice(invoice);
    setShowForm(true);
  };

  const handleSendTbai = async (invoice: Invoice) => {
    if (!confirm(`¿Enviar la factura ${invoice.series ?? ''}-${invoice.invoiceNumber ?? ''} a TicketBAI?`)) return;

    const response = await fetch(`/api/invoices/${invoice.id}/tbai`, { method: 'POST' });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      alert(body.error ?? 'Error al enviar a TicketBAI');
    } else {
      alert('Factura registrada en TicketBAI');
    }
    await fetchInvoices();
  };

  const handleDelete = async (id: string) => {
    try {
      const response = await fetch(`/api/invoices/${id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        await fetchInvoices();
      } else {
        alert('Error al eliminar la factura');
      }
    } catch (error) {
      console.error('Error deleting invoice:', error);
      alert('Error al eliminar la factura');
    }
  };

  const handleSubmit = async (data: InvoiceFormData, pdf?: File) => {
    try {
      const payload = {
        ...data,
        companyId: DEFAULT_COMPANY_ID,
        type: 'issued',
      };

      const url = editingInvoice ? `/api/invoices/${editingInvoice.id}` : '/api/invoices';
      const method = editingInvoice ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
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
        await fetchInvoices();
        setShowForm(false);
        setEditingInvoice(undefined);
      } else {
        const error = await response.json();
        alert(error.error || 'Error al guardar la factura');
      }
    } catch (error) {
      console.error('Error saving invoice:', error);
      alert('Error al guardar la factura');
    }
  };

  const handleTenantSubmit = async (data: TenantFormData) => {
    try {
      const response = await fetch('/api/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, companyId: DEFAULT_COMPANY_ID }),
      });

      if (response.ok) {
        await fetchTenants();
        setShowTenantForm(false);
      } else {
        const error = await response.json();
        alert(error.error || 'Error al crear inquilino');
      }
    } catch (error) {
      console.error('Error creating tenant:', error);
      alert('Error al crear inquilino');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-gray-600">Cargando...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Facturas Emitidas</h1>
          <p className="text-gray-600 mt-2">Gestiona las facturas que emites a tus clientes</p>
        </div>
        <button
          onClick={handleCreate}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
        >
          <Plus className="w-5 h-5" />
          Nueva Factura
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
        <select
          value={tenantFilter}
          onChange={(event) => setTenantFilter(event.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 shadow-sm min-w-56 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="all">Todos los inquilinos</option>
          {tenants.map((tenant) => (
            <option key={tenant.id} value={tenant.id}>
              {tenant.name}
            </option>
          ))}
        </select>
        <select
          value={propertyFilter}
          onChange={(event) => setPropertyFilter(event.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 shadow-sm min-w-56 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="all">Todos los pisos</option>
          {properties.map((property) => (
            <option key={property.id} value={property.id}>
              {property.name}
            </option>
          ))}
        </select>
      </div>

      <InvoiceTable
        contactNames={Object.fromEntries(tenants.map((tenant) => [tenant.id, tenant.name]))}
        onSendTbai={handleSendTbai}
        invoices={invoices.filter(
          (invoice) =>
            (tenantFilter === 'all' || invoice.contactId === tenantFilter) &&
            (propertyFilter === 'all' || invoice.propertyId === propertyFilter)
        )}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />

      {showForm && (
        <InvoiceForm
          invoice={editingInvoice}
          companyId={DEFAULT_COMPANY_ID}
          onSubmit={handleSubmit}
          onCancel={() => {
            setShowForm(false);
            setEditingInvoice(undefined);
          }}
          type="issued"
          tenants={tenants}
          properties={properties}
          onCreateTenant={() => setShowTenantForm(true)}
        />
      )}

      {showTenantForm && (
        <TenantForm
          companyId={DEFAULT_COMPANY_ID}
          properties={properties}
          onSubmit={handleTenantSubmit}
          onCancel={() => setShowTenantForm(false)}
        />
      )}
    </div>
  );
}
