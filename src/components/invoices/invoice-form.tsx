'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { invoiceFormSchema, InvoiceFormData } from '@/lib/validations/invoice';
import { Invoice, Contact, Property } from '@/lib/db/schema';
import { X, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface InvoiceFormProps {
  invoice?: Invoice;
  companyId: string;
  onSubmit: (data: InvoiceFormData, pdf?: File) => Promise<void>;
  onCancel: () => void;
  type: 'issued' | 'received';
  tenants?: Contact[];
  properties?: Property[];
  onCreateTenant?: () => void;
}

export function InvoiceForm({ invoice, companyId, onSubmit, onCancel, type, tenants = [], properties = [], onCreateTenant }: InvoiceFormProps) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<InvoiceFormData>({
    resolver: zodResolver(invoiceFormSchema),
    defaultValues: invoice ? {
      type: invoice.type as 'issued' | 'received',
      status: (invoice.status as any) || 'draft',
      invoiceNumber: invoice.invoiceNumber || '',
      series: invoice.series || '',
      issueDate: invoice.issueDate ? new Date(invoice.issueDate).toISOString().split('T')[0] : '',
      dueDate: invoice.dueDate ? new Date(invoice.dueDate).toISOString().split('T')[0] : '',
      contactId: invoice.contactId || '',
      propertyId: invoice.propertyId || '',
      subtotal: parseFloat(invoice.subtotal?.toString() || '0'),
      taxBase: parseFloat(invoice.taxBase?.toString() || '0'),
      vatRate: parseFloat(invoice.vatRate?.toString() || '21'),
      vatAmount: parseFloat(invoice.vatAmount?.toString() || '0'),
      irpfRate: parseFloat(invoice.irpfRate?.toString() || '0'),
      irpfAmount: parseFloat(invoice.irpfAmount?.toString() || '0'),
      total: parseFloat(invoice.total?.toString() || '0'),
      description: invoice.description || '',
      concept: invoice.concept || '',
    } : {
      type,
      status: 'draft',
      issueDate: new Date().toISOString().split('T')[0],
      vatRate: 21,
      irpfRate: 0,
      irpfAmount: 0,
      subtotal: 0,
      taxBase: 0,
      vatAmount: 0,
      total: 0,
      concept: '',
    },
  });

  // Calcular automáticamente los importes
  const subtotal = watch('subtotal');
  const vatRate = watch('vatRate');
  const irpfRate = watch('irpfRate');

  useEffect(() => {
    const sub = Number(subtotal) || 0;
    const vat = Number(vatRate) || 0;
    const irpf = Number(irpfRate) || 0;

    const taxBase = sub;
    const vatAmount = (sub * vat) / 100;
    const irpfAmount = (sub * irpf) / 100;
    const total = sub + vatAmount - irpfAmount;

    setValue('taxBase', taxBase);
    setValue('vatAmount', vatAmount);
    setValue('irpfAmount', irpfAmount);
    setValue('total', total);
  }, [subtotal, vatRate, irpfRate, setValue]);

  const pdfInput = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [readMessage, setReadMessage] = useState<string | null>(null);

  // Al elegir un PDF en una factura nueva, se lee y se rellenan los campos. No guarda nada:
  // el usuario revisa y corrige antes de pulsar Guardar.
  const readPdf = async (file: File) => {
    setReading(true);
    setReadMessage(null);
    try {
      const body = new FormData();
      body.append('file', file);
      const response = await fetch('/api/invoices/extract', { method: 'POST', body });
      const data = await response.json();
      if (!response.ok) {
        setReadMessage(data.error ?? 'No se pudo leer el PDF');
        return;
      }
      const set = (name: keyof InvoiceFormData, value: unknown) => {
        if (value !== null && value !== undefined && value !== '') setValue(name, value as never);
      };
      set('series', data.series);
      set('invoiceNumber', data.invoiceNumber);
      set('issueDate', data.issueDate);
      set('dueDate', data.dueDate);
      set('concept', data.concept);
      set('subtotal', data.subtotal);
      set('taxBase', data.subtotal);
      set('vatRate', data.vatRate);
      set('vatAmount', data.vatAmount);
      set('irpfRate', data.irpfRate);
      set('irpfAmount', data.irpfAmount);
      set('total', data.total);
      if (type === 'issued') {
        set('contactId', data.contactId ?? '');
        set('propertyId', data.propertyId ?? '');
      }
      setReadMessage(
        type === 'issued' && data.receiverNif && !data.contactId
          ? `Factura leída. El cliente ${data.receiverName ?? data.receiverNif} no existe como inquilino: créalo o selecciónalo.`
          : 'Factura leída. Revisa los campos antes de guardar.'
      );
    } catch {
      setReadMessage('No se pudo leer el PDF. Rellénalo a mano.');
    } finally {
      setReading(false);
    }
  };

  const onSubmitForm = async (data: InvoiceFormData) => {
    const pdf = pdfInput.current?.files?.[0];
    await onSubmit({ ...data, type }, pdf);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900">
            {invoice ? 'Editar' : 'Nueva'} Factura {type === 'issued' ? 'Emitida' : 'Recibida'}
          </h2>
          <button
            onClick={onCancel}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmitForm)} className="p-6 space-y-6">
          {/* Información básica */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Serie
              </label>
              <input
                {...register('series')}
                type="text"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {errors.series && (
                <p className="mt-1 text-sm text-red-600">{errors.series.message}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Número
              </label>
              <input
                {...register('invoiceNumber')}
                type="text"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {errors.invoiceNumber && (
                <p className="mt-1 text-sm text-red-600">{errors.invoiceNumber.message}</p>
              )}
            </div>
          </div>

          {/* Proveedor (recibidas) */}
          {type === 'received' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Proveedor *</label>
              <select
                {...register('contactId')}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Seleccionar proveedor</option>
                {tenants.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </select>
              {errors.contactId && <p className="mt-1 text-sm text-red-600">{errors.contactId.message}</p>}
            </div>
          )}

          {/* Inquilino y Piso (solo para facturas emitidas) */}
          {type === 'issued' && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Inquilino *
                </label>
                <div className="flex gap-2">
                  <select
                    {...register('contactId', {
                      onChange: (e) => {
                        const tenant = tenants.find((t) => t.id === e.target.value);
                        if (tenant?.propertyId) setValue('propertyId', tenant.propertyId);
                      },
                    })}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Seleccionar inquilino</option>
                    {tenants.map((tenant) => (
                      <option key={tenant.id} value={tenant.id}>
                        {tenant.name}
                      </option>
                    ))}
                  </select>
                  {onCreateTenant && (
                    <button
                      type="button"
                      onClick={onCreateTenant}
                      className="px-3 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200"
                      title="Crear nuevo inquilino"
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  )}
                </div>
                {errors.contactId && (
                  <p className="mt-1 text-sm text-red-600">{errors.contactId.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Piso *
                </label>
                <select
                  {...register('propertyId')}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Seleccionar piso</option>
                  {properties.map((property) => (
                    <option key={property.id} value={property.id}>
                      {property.name}
                    </option>
                  ))}
                </select>
                {errors.propertyId && (
                  <p className="mt-1 text-sm text-red-600">{errors.propertyId.message}</p>
                )}
              </div>
            </div>
          )}

          {/* Fechas */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Fecha de Emisión *
              </label>
              <input
                {...register('issueDate')}
                type="date"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {errors.issueDate && (
                <p className="mt-1 text-sm text-red-600">{errors.issueDate.message}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Fecha de Vencimiento
              </label>
              <input
                {...register('dueDate')}
                type="date"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Concepto */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Concepto *
            </label>
            <input
              {...register('concept')}
              type="text"
              placeholder="Ej: Alquiler mes de Enero"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {errors.concept && (
              <p className="mt-1 text-sm text-red-600">{errors.concept.message}</p>
            )}
          </div>

          {/* Descripción */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Descripción
            </label>
            <textarea
              {...register('description')}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Importes */}
          <div className="bg-gray-50 p-4 rounded-lg space-y-4">
            <h3 className="font-semibold text-gray-900">Importes</h3>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Subtotal (€) *
                </label>
                <input
                  {...register('subtotal', { valueAsNumber: true })}
                  type="number"
                  step="0.01"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {errors.subtotal && (
                  <p className="mt-1 text-sm text-red-600">{errors.subtotal.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  IVA (%)
                </label>
                <input
                  {...register('vatRate', { valueAsNumber: true })}
                  type="number"
                  step="0.01"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  IRPF (%)
                </label>
                <input
                  {...register('irpfRate', { valueAsNumber: true })}
                  type="number"
                  step="0.01"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="bg-indigo-50 p-3 rounded-md">
                <p className="text-sm font-medium text-gray-600">Total</p>
                <p className="text-2xl font-bold text-indigo-600">
                  {new Intl.NumberFormat('es-ES', {
                    style: 'currency',
                    currency: 'EUR',
                  }).format(watch('total') || 0)}
                </p>
              </div>
            </div>
          </div>

          {/* Estado */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Estado
            </label>
            <select
              {...register('status')}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="draft">Borrador</option>
              <option value="pending">Pendiente</option>
              <option value="sent">Enviada</option>
              <option value="paid">Pagada</option>
              <option value="overdue">Vencida</option>
              <option value="cancelled">Cancelada</option>
            </select>
          </div>

          {/* Factura en PDF */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Factura en PDF (opcional)</label>
            <input
              ref={pdfInput}
              type="file"
              accept="application/pdf"
              disabled={reading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file && !invoice) readPdf(file);
              }}
              className="block w-full text-sm text-gray-700 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200"
            />
            {reading && <p className="mt-1 text-xs text-indigo-600">Leyendo el PDF…</p>}
            {readMessage && <p className="mt-1 text-xs text-gray-600">{readMessage}</p>}
            {invoice?.pdfPath && (
              <p className="mt-1 text-xs text-gray-500">Ya tiene un PDF; si subes otro lo reemplazará.</p>
            )}
          </div>

          {/* Botones */}
          <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50"
            >
              {isSubmitting ? 'Guardando...' : invoice ? 'Actualizar' : 'Crear'} Factura
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
