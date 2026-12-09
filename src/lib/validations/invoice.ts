import { z } from 'zod';

const emptyToUndefined = (value: unknown) => (value === '' || value === null ? undefined : value);

const invoiceBaseSchema = z.object({
  type: z.enum(['issued', 'received']),
  status: z.enum(['draft', 'pending', 'sent', 'paid', 'overdue', 'cancelled']).default('draft'),

  // Referencia
  invoiceNumber: z.string().optional(),
  series: z.string().optional(),
  issueDate: z.preprocess(emptyToUndefined, z.coerce.date()),
  dueDate: z.preprocess(emptyToUndefined, z.coerce.date().optional()),

  // Relaciones
  contactId: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  propertyId: z.preprocess(emptyToUndefined, z.string().uuid().optional()),

  // Importes
  subtotal: z.number().or(z.string()).transform(val => typeof val === 'string' ? parseFloat(val) : val),
  taxBase: z.number().or(z.string()).transform(val => typeof val === 'string' ? parseFloat(val) : val),
  vatRate: z.number().or(z.string()).transform(val => typeof val === 'string' ? parseFloat(val) : val).default(21),
  vatAmount: z.number().or(z.string()).transform(val => typeof val === 'string' ? parseFloat(val) : val),
  irpfRate: z.number().or(z.string()).transform(val => typeof val === 'string' ? parseFloat(val) : val).default(0),
  irpfAmount: z.number().or(z.string()).transform(val => typeof val === 'string' ? parseFloat(val) : val).default(0),
  total: z.number().or(z.string()).transform(val => typeof val === 'string' ? parseFloat(val) : val),

  // Metadatos
  description: z.string().optional(),
  concept: z.string().optional(),
});

const requireTenantAndPropertyForIssued = (
  data: { type: 'issued' | 'received'; contactId?: string; propertyId?: string },
  ctx: z.RefinementCtx,
) => {
  if (data.type !== 'issued') return;
  if (!data.contactId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['contactId'], message: 'Selecciona un inquilino' });
  }
  if (!data.propertyId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['propertyId'], message: 'Selecciona un piso' });
  }
};

// Schema para crear/editar factura
export const invoiceSchema = invoiceBaseSchema.superRefine(requireTenantAndPropertyForIssued);

// Schema para formulario de factura (con validaciones más estrictas)
export const invoiceFormSchema = invoiceBaseSchema
  .extend({
    issueDate: z.string().min(1, 'La fecha de emisión es obligatoria'),
    dueDate: z.string().optional(),
    subtotal: z.number().min(0, 'El subtotal debe ser positivo'),
    taxBase: z.number().min(0, 'La base imponible debe ser positiva'),
    vatAmount: z.number().min(0, 'El IVA debe ser positivo o cero'),
    total: z.number().min(0.01, 'El total debe ser mayor que cero'),
    concept: z.string().min(1, 'El concepto es obligatorio'),
  })
  .superRefine(requireTenantAndPropertyForIssued);

export type InvoiceFormData = z.infer<typeof invoiceFormSchema>;
export type InvoiceData = z.infer<typeof invoiceSchema>;
