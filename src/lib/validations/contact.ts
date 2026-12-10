import { z } from 'zod';

// Schema base para contactos (inquilinos, proveedores, clientes)
export const contactSchema = z.object({
  type: z.enum(['tenant', 'supplier', 'customer']),
  name: z.string().min(1, 'El nombre es obligatorio'),
  nif: z.string().optional(),
  email: z.string().email('Email inválido').optional().or(z.literal('')),
  phone: z.string().optional(),
  address: z.string().optional(),
  postalCode: z.string().trim().max(10, 'Código postal no válido').optional(),
  city: z.string().trim().optional(),
  iban: z.string().optional(),
  notes: z.string().optional(),
});

// Schema específico para inquilinos
export const tenantSchema = contactSchema.extend({
  type: z.literal('tenant'),
  propertyId: z.string().uuid('Debe seleccionar un piso').optional(),
});

export type ContactFormData = z.infer<typeof contactSchema>;
export type TenantFormData = z.infer<typeof tenantSchema>;
