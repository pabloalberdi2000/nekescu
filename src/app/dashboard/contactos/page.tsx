'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Contact } from '@/lib/db/schema';
import { ContactFormData } from '@/lib/validations/contact';
import { ContactForm } from '@/components/contacts/contact-form';
import { Edit, Plus, Trash2 } from 'lucide-react';

type ContactType = ContactFormData['type'];
type Filter = 'all' | ContactType;

const DEFAULT_COMPANY_ID = process.env.NEXT_PUBLIC_DEFAULT_COMPANY_ID || '00000000-0000-0000-0000-000000000001';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'tenant', label: 'Inquilinos' },
  { value: 'supplier', label: 'Proveedores' },
  { value: 'customer', label: 'Clientes' },
];

const TYPE_LABELS: Record<ContactType, string> = {
  tenant: 'Inquilino',
  supplier: 'Proveedor',
  customer: 'Cliente',
};

const TYPE_STYLES: Record<ContactType, string> = {
  tenant: 'bg-blue-100 text-blue-700',
  supplier: 'bg-amber-100 text-amber-700',
  customer: 'bg-emerald-100 text-emerald-700',
};

export default function ContactosPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | undefined>();

  const fetchContacts = useCallback(async () => {
    try {
      const response = await fetch(`/api/contacts?companyId=${DEFAULT_COMPANY_ID}`);
      if (!response.ok) throw new Error('No se pudieron cargar los contactos');
      setContacts(await response.json());
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Error desconocido');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchContacts();
  }, [fetchContacts]);

  const visibleContacts = useMemo(
    () => (filter === 'all' ? contacts : contacts.filter((contact) => contact.type === filter)),
    [contacts, filter]
  );

  const countByType = (value: Filter) =>
    value === 'all' ? contacts.length : contacts.filter((contact) => contact.type === value).length;

  const openCreate = () => {
    setEditing(undefined);
    setFormOpen(true);
  };

  const openEdit = (contact: Contact) => {
    setEditing(contact);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(undefined);
  };

  const handleSave = async (data: ContactFormData) => {
    const response = await fetch(editing ? `/api/contacts/${editing.id}` : '/api/contacts', {
      method: editing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editing ? data : { ...data, companyId: DEFAULT_COMPANY_ID }),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      alert(body.error ?? 'Error al guardar el contacto');
      return;
    }

    closeForm();
    await fetchContacts();
  };

  const handleDelete = async (contact: Contact) => {
    if (!confirm(`¿Eliminar a ${contact.name}?`)) return;

    const response = await fetch(`/api/contacts/${contact.id}`, { method: 'DELETE' });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      alert(body.error ?? 'Error al eliminar el contacto');
      return;
    }

    await fetchContacts();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Contactos</h1>
          <p className="text-gray-600 mt-2">Inquilinos, proveedores y clientes</p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
        >
          <Plus className="w-5 h-5" />
          Nuevo contacto
        </button>
      </div>

      <div className="flex gap-2 flex-wrap">
        {FILTERS.map((option) => (
          <button
            key={option.value}
            onClick={() => setFilter(option.value)}
            className={`px-4 py-2 rounded-full text-sm font-medium border transition-colors ${
              filter === option.value
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
            }`}
          >
            {option.label} ({countByType(option.value)})
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-gray-600">Cargando...</div>
      ) : loadError ? (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4">{loadError}</div>
      ) : visibleContacts.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No hay contactos</h3>
          <p className="text-gray-600">Crea el primero con el botón &quot;Nuevo contacto&quot;</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nombre</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tipo</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">NIF/NIE</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Teléfono</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Acciones</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {visibleContacts.map((contact) => {
                  const type = contact.type as ContactType;
                  return (
                    <tr key={contact.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{contact.name}</td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${TYPE_STYLES[type] ?? 'bg-gray-100 text-gray-700'}`}
                        >
                          {TYPE_LABELS[type] ?? contact.type}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{contact.nif || '-'}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{contact.email || '-'}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{contact.phone || '-'}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                        <div className="flex items-center justify-end gap-3">
                          <button onClick={() => openEdit(contact)} className="text-indigo-600 hover:text-indigo-900" title="Editar">
                            <Edit className="w-4 h-4" />
                          </button>
                          <button onClick={() => handleDelete(contact)} className="text-red-600 hover:text-red-900" title="Eliminar">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {formOpen && (
        <ContactForm
          contact={editing}
          defaultType={filter === 'all' ? 'tenant' : filter}
          onSubmit={handleSave}
          onCancel={closeForm}
        />
      )}
    </div>
  );
}
