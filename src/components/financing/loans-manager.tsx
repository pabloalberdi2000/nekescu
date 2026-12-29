'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2, Upload } from 'lucide-react';

export interface LoanYear {
  year: number;
  interest: number;
  principal: number;
  prepaid: number;
  endingPrincipal: number;
}

export interface LoanPrepaymentRow {
  id: string;
  date: string;
  amount: number;
  mode: string;
}

export interface LoanRow {
  id: string;
  name: string;
  lender: string | null;
  contractNumber: string | null;
  principal: number;
  annualRate: number;
  rateType: string;
  termMonths: number;
  source: string;
  paidInstallments: number;
  totalInstallments: number;
  pendingPrincipal: number;
  nextPaymentDate: string | null;
  nextPaymentAmount: number | null;
  years: LoanYear[];
  prepayments: LoanPrepaymentRow[];
}

const modeLabels: Record<string, string> = {
  reduce_term: 'Reduce plazo',
  reduce_installment: 'Reduce cuota',
};

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const rateTypes: Record<string, string> = { fixed: 'Fijo', variable: 'Variable', mixed: 'Mixto', unknown: '—' };

const inputClass =
  'px-3 py-2 border border-gray-300 rounded-md bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

export function LoansManager({ loans, currentYear }: { loans: LoanRow[]; currentYear: number }) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    setUploading(true);
    try {
      const response = await fetch('/api/loans', { method: 'POST', body });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        alert(error.error ?? 'Error al guardar el préstamo');
        return;
      }
      form.reset();
      router.refresh();
    } finally {
      setUploading(false);
    }
  };

  const handlePrepayment = async (event: FormEvent<HTMLFormElement>, loan: LoanRow) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const response = await fetch(`/api/loans/${loan.id}/prepayments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        date: data.get('date'),
        amount: data.get('amount'),
        mode: data.get('mode'),
      }),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      alert(error.error ?? 'Error al registrar la amortización');
      return;
    }
    form.reset();
    router.refresh();
  };

  const handleDeletePrepayment = async (loan: LoanRow, prepayment: LoanPrepaymentRow) => {
    if (!confirm(`¿Borrar la amortización de ${eur.format(prepayment.amount)} del ${prepayment.date}?`)) return;
    const response = await fetch(`/api/loans/${loan.id}/prepayments/${prepayment.id}`, { method: 'DELETE' });
    if (!response.ok) {
      alert('Error al borrar la amortización');
      return;
    }
    router.refresh();
  };

  const handleDelete = async (loan: LoanRow) => {
    if (!confirm(`¿Borrar el préstamo "${loan.name}" y su cuadro?`)) return;
    const response = await fetch(`/api/loans/${loan.id}`, { method: 'DELETE' });
    if (!response.ok) {
      alert('Error al borrar el préstamo');
      return;
    }
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nombre (opcional)</label>
          <input name="name" placeholder="Si se deja vacío se usa la entidad y el número de contrato" className={`${inputClass} w-full`} />
        </div>
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-1">Contrato del préstamo (PDF) *</label>
          <input
            name="file"
            type="file"
            accept="application/pdf"
            required
            className="block w-full text-sm text-gray-700 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200"
          />
          <p className="text-xs text-gray-500 mt-2">
            Se leen capital, tipo, plazo y cuadro del contrato. Si el contrato no trae cuadro, se calcula con cuota constante.
          </p>
        </div>
        <div className="md:col-span-2 flex justify-end">
          <button
            type="submit"
            disabled={uploading}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            {uploading ? 'Leyendo contrato...' : 'Subir contrato'}
          </button>
        </div>
      </form>

      {loans.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <p className="text-gray-600">Todavía no hay préstamos personales registrados</p>
        </div>
      ) : (
        <div className="space-y-4">
          {loans.map((loan) => {
            const thisYear = loan.years.find((y) => y.year === currentYear);
            return (
              <div key={loan.id} className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="p-6 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-lg font-semibold text-gray-900">{loan.name}</p>
                    <p className="text-sm text-gray-500">
                      {loan.lender ?? 'Entidad no indicada'}
                      {loan.contractNumber ? ` · Contrato ${loan.contractNumber}` : ''}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      {loan.annualRate.toLocaleString('es-ES', { maximumFractionDigits: 4 })} % · {rateTypes[loan.rateType] ?? loan.rateType} ·{' '}
                      {loan.termMonths} meses · cuadro {loan.source === 'contract' ? 'del contrato' : 'calculado'}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <a
                      href={`/api/loans/${loan.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-2 text-sm border border-gray-300 rounded-md hover:bg-gray-50"
                    >
                      Ver contrato
                    </a>
                    <button
                      onClick={() => handleDelete(loan)}
                      className="px-3 py-2 text-sm text-red-600 border border-red-200 rounded-md hover:bg-red-50 flex items-center gap-1"
                    >
                      <Trash2 className="w-4 h-4" /> Borrar
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-5 gap-4 px-6 pb-6">
                  <div>
                    <p className="text-xs text-gray-500 uppercase">Capital inicial</p>
                    <p className="font-semibold text-gray-900">{eur.format(loan.principal)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 uppercase">Pendiente hoy</p>
                    <p className="font-semibold text-gray-900">{eur.format(loan.pendingPrincipal)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 uppercase">Cuotas pagadas</p>
                    <p className="font-semibold text-gray-900">
                      {loan.paidInstallments} / {loan.totalInstallments}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 uppercase">Próxima cuota</p>
                    <p className="font-semibold text-gray-900">
                      {loan.nextPaymentDate ? `${loan.nextPaymentDate} · ${eur.format(loan.nextPaymentAmount ?? 0)}` : 'Ninguna'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 uppercase">Intereses {currentYear}</p>
                    <p className="font-semibold text-gray-900">{eur.format(thisYear?.interest ?? 0)}</p>
                  </div>
                </div>

                <details className="border-t border-gray-200 px-6 py-4" open>
                  <summary className="cursor-pointer text-sm font-medium text-indigo-700">Intereses por año</summary>
                  <div className="overflow-x-auto mt-4">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="text-left text-xs text-gray-500 uppercase">
                          <th className="py-2 pr-4">Año</th>
                          <th className="py-2 pr-4 text-right">Intereses</th>
                          <th className="py-2 pr-4 text-right">Amortización de capital</th>
                          <th className="py-2 pr-4 text-right">Amortización anticipada</th>
                          <th className="py-2 text-right">Capital pendiente a 31/12</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {loan.years.map((y) => (
                          <tr key={y.year} className={y.year === currentYear ? 'bg-indigo-50' : undefined}>
                            <td className="py-2 pr-4 font-medium">
                              {y.year}
                              {y.year === currentYear ? ' (este año)' : ''}
                            </td>
                            <td className="py-2 pr-4 text-right">{eur.format(y.interest)}</td>
                            <td className="py-2 pr-4 text-right">{eur.format(y.principal)}</td>
                            <td className="py-2 pr-4 text-right">{y.prepaid > 0 ? eur.format(y.prepaid) : '—'}</td>
                            <td className="py-2 text-right">{eur.format(y.endingPrincipal)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-6">
                    <p className="text-sm font-medium text-gray-900">Amortizaciones anticipadas</p>
                    {loan.prepayments.length === 0 ? (
                      <p className="text-sm text-gray-500 mt-2">Ninguna registrada.</p>
                    ) : (
                      <ul className="mt-2 divide-y divide-gray-200 text-sm">
                        {loan.prepayments.map((p) => (
                          <li key={p.id} className="py-2 flex items-center justify-between gap-4">
                            <span>
                              {p.date} · {eur.format(p.amount)} · {modeLabels[p.mode] ?? p.mode}
                            </span>
                            <button
                              onClick={() => handleDeletePrepayment(loan, p)}
                              className="text-red-600 hover:underline"
                            >
                              Borrar
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}

                    <form
                      onSubmit={(event) => handlePrepayment(event, loan)}
                      className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
                    >
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">Fecha</label>
                        <input name="date" type="date" required className={`${inputClass} w-full`} />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">Importe</label>
                        <input name="amount" type="number" step="0.01" min="0.01" required className={`${inputClass} w-full`} />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">Modalidad</label>
                        <select name="mode" required className={`${inputClass} w-full`}>
                          <option value="reduce_term">Reducir plazo (misma cuota)</option>
                          <option value="reduce_installment">Reducir cuota (mismo plazo)</option>
                        </select>
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm hover:bg-indigo-700"
                      >
                        Registrar amortización
                      </button>
                    </form>
                  </div>
                </details>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
