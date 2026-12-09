'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { bankAccountSchema, BankAccountFormData } from '@/lib/validations/bank-account';
import { BankAccount } from '@/lib/db/schema';

const inputClass =
  'w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500';

interface BankAccountFormProps {
  account?: BankAccount;
  onSubmit: (data: BankAccountFormData) => Promise<void>;
  onCancel: () => void;
}

export function BankAccountForm({ account, onSubmit, onCancel }: BankAccountFormProps) {
  const isLinked = Boolean(account?.accountUid);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<BankAccountFormData>({
    resolver: zodResolver(bankAccountSchema),
    defaultValues: {
      name: account?.name ?? '',
      iban: account?.iban ?? '',
      bankName: account?.bankName ?? '',
      currency: account?.currency ?? 'EUR',
      balance: account?.balance ?? '',
    },
  });

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900">
            {account ? 'Editar cuenta' : 'Nueva cuenta'}
          </h2>
          <button type="button" onClick={onCancel} className="text-gray-400 hover:text-gray-600">
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nombre de la cuenta *</label>
            <input {...register('name')} type="text" placeholder="Ej: Cuenta alquileres" className={inputClass} />
            {errors.name && <p className="mt-1 text-sm text-red-600">{errors.name.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">IBAN *</label>
            <input {...register('iban')} type="text" placeholder="ES00 0000 0000 00 0000000000" className={inputClass} />
            {errors.iban && <p className="mt-1 text-sm text-red-600">{errors.iban.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Banco</label>
              <input {...register('bankName')} type="text" placeholder="Bankinter" className={inputClass} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Moneda</label>
              <input {...register('currency')} type="text" maxLength={3} className={inputClass} />
              {errors.currency && <p className="mt-1 text-sm text-red-600">{errors.currency.message}</p>}
            </div>
          </div>

          {!isLinked && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Saldo inicial</label>
              <input {...register('balance')} type="text" placeholder="0,00" className={inputClass} />
              <p className="mt-1 text-xs text-gray-500">
                Si lo dejas vacío, se toma del primer saldo del fichero al importar.
              </p>
              {errors.balance && <p className="mt-1 text-sm text-red-600">{errors.balance.message}</p>}
            </div>
          )}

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
              {isSubmitting ? 'Guardando...' : account ? 'Actualizar' : 'Crear'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
