import { z } from 'zod';

export const DOCUMENT_TYPES = {
  contrato: 'Contrato',
  recibo: 'Recibo',
  justificante: 'Justificante',
  presupuesto: 'Presupuesto',
  otro: 'Otro',
} as const;

export type DocumentType = keyof typeof DOCUMENT_TYPES;

export const documentSchema = z.object({
  title: z.string().trim().min(1, 'El título es obligatorio').max(200, 'Máximo 200 caracteres'),
  type: z.enum(['contrato', 'recibo', 'justificante', 'presupuesto', 'otro'], {
    errorMap: () => ({ message: 'Selecciona un tipo' }),
  }),
  description: z.string().trim().max(2000, 'Máximo 2000 caracteres').optional(),
  documentDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha no válida')
    .optional()
    .or(z.literal('')),
});

export type DocumentFormData = z.infer<typeof documentSchema>;

export function toDocumentValues(data: DocumentFormData) {
  return {
    title: data.title,
    type: data.type,
    description: data.description || null,
    documentDate: data.documentDate ? new Date(data.documentDate) : null,
  };
}
