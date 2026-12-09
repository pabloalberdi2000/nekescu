import { z } from 'zod';

export const bankAccountSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio'),
  iban: z.string().trim().min(1, 'El IBAN es obligatorio'),
  bankName: z.string().trim().optional(),
  currency: z.string().trim().length(3, 'La moneda debe tener 3 letras (ej. EUR)').optional(),
  balance: z.string().trim().optional(),
});

export type BankAccountFormData = z.infer<typeof bankAccountSchema>;

export class InvalidBankAccountError extends Error {}

const IBAN_REGEX = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/;
const BALANCE_REGEX = /^-?\d+(\.\d{1,2})?$/;

export function prepareBankAccount(data: BankAccountFormData) {
  const iban = data.iban.replace(/\s+/g, '').toUpperCase();
  if (!IBAN_REGEX.test(iban)) throw new InvalidBankAccountError('IBAN no válido');

  const balance = data.balance ? data.balance.replace(',', '.') : null;
  if (balance !== null && !BALANCE_REGEX.test(balance)) {
    throw new InvalidBankAccountError('Saldo no válido');
  }

  return {
    name: data.name,
    iban,
    bankName: data.bankName || null,
    currency: (data.currency || 'EUR').toUpperCase(),
    balance,
  };
}
