'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';

export interface TbaiTenant {
  id: string;
  name: string;
  nif: string | null;
}

export interface TbaiProperty {
  id: string;
  name: string;
}

export interface TbaiMovement {
  id: string;
  date: string;
  amount: string;
  description: string | null;
}

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const dateFormat = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC' });
const todayLabel = () => new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid' }).format(new Date());
const inputClass =
  'w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500';

export function SendTbaiButton({
  movement,
  tenants,
  properties,
  defaultSeries,
  defaultNumber,
}: {
  movement: TbaiMovement;
  tenants: TbaiTenant[];
  properties: TbaiProperty[];
  defaultSeries: string;
  defaultNumber: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [contactId, setContactId] = useState('');
  const [propertyId, setPropertyId] = useState('');
  const [series, setSeries] = useState(defaultSeries);
  const [number, setNumber] = useState(defaultNumber);
  const [concept, setConcept] = useState('Arrendamiento exento artículo 20');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!contactId || !propertyId) {
      alert('Selecciona inquilino y piso');
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(`/api/bank-transactions/${movement.id}/tbai`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contactId, propertyId, series, number, concept }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        alert(body.error ?? 'Error al enviar a TicketBAI');
        return;
      }
      alert(`Factura ${series}-${number} registrada en TicketBAI y vinculada al movimiento`);
      setOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button onClick={() => setOpen(true)} className="text-xs text-emerald-700 hover:underline">
        Generar factura
      </button>

      {open && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <h2 className="text-xl font-bold text-gray-900">Enviar factura a TicketBAI</h2>
              <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              <div className="grid grid-cols-2 gap-4 bg-gray-50 rounded-md p-4 text-sm">
                <div>
                  <p className="text-gray-500">Importe del movimiento</p>
                  <p className="font-semibold text-gray-900">{eur.format(Number(movement.amount))}</p>
                </div>
                <div>
                  <p className="text-gray-500">Fecha de entrega (movimiento)</p>
                  <p className="font-semibold text-gray-900">{dateFormat.format(new Date(movement.date))}</p>
                </div>
                <div>
                  <p className="text-gray-500">Fecha de emisión (hoy)</p>
                  <p className="font-semibold text-gray-900">{todayLabel()}</p>
                </div>
                <div>
                  <p className="text-gray-500">IVA</p>
                  <p className="font-semibold text-gray-900">Exento artículo 20 (E1)</p>
                </div>
                <div className="col-span-2">
                  <p className="text-gray-500">Descripción del movimiento</p>
                  <p className="text-gray-900">{movement.description || '-'}</p>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Inquilino *</label>
                <select value={contactId} onChange={(e) => setContactId(e.target.value)} className={inputClass} required>
                  <option value="">Seleccionar inquilino</option>
                  {tenants.map((tenant) => (
                    <option key={tenant.id} value={tenant.id}>
                      {tenant.name} {tenant.nif ? `(${tenant.nif})` : '(sin NIF)'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Piso *</label>
                <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)} className={inputClass} required>
                  <option value="">Seleccionar piso</option>
                  {properties.map((property) => (
                    <option key={property.id} value={property.id}>
                      {property.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Serie *</label>
                  <input value={series} onChange={(e) => setSeries(e.target.value)} className={inputClass} required />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Número *</label>
                  <input value={number} onChange={(e) => setNumber(e.target.value)} className={inputClass} required />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Concepto *</label>
                <input value={concept} onChange={(e) => setConcept(e.target.value)} className={inputClass} required />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? 'Enviando a TicketBAI...' : 'Enviar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
