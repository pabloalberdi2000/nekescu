'use client';

import { FormEvent, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2, Upload } from 'lucide-react';

export interface LoanYear {
  year: number;
  interest: number;
  prepaid: number;
  endingPrincipal: number;
  paid: number;
}

export interface LoanPrepaymentRow {
  id: string;
  date: string;
  amount: number;
}

export interface LoanInterestPaymentRow {
  id: string;
  date: string;
  amount: number;
}

export interface InterestCandidate {
  id: string;
  date: string;
  amount: number;
  description: string;
}

export interface LoanRow {
  id: string;
  name: string;
  lender: string | null;
  contractNumber: string | null;
  principal: number;
  annualRate: number;
  rateType: string;
  maturityDate: string;
  pendingPrincipal: number;
  paidOff: boolean;
  accruedToDate: number;
  paidTotal: number;
  owedToDate: number;
  startOfYearPending: number;
  amortized: number;
  amortizedPct: number;
  current: LoanYear;
  history: LoanYear[];
  prepayments: LoanPrepaymentRow[];
  interestPayments: LoanInterestPaymentRow[];
}

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const pctFmt = (value: number) => value.toLocaleString('es-ES', { maximumFractionDigits: 2 });
const rateTypes: Record<string, string> = { fixed: 'Fijo', variable: 'Variable', mixed: 'Mixto', unknown: '—' };

const inputClass =
  'px-3 py-2 border border-gray-300 rounded-md bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

export function LoansManager({
  loans,
  currentYear,
  candidates,
  loanOptions,
}: {
  loans: LoanRow[];
  currentYear: number;
  candidates: InterestCandidate[];
  loanOptions: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [chosen, setChosen] = useState<Record<string, string>>({});
  // Una sola petición de escritura a la vez: un doble clic no repite la operación.
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);

  const handleRename = (loan: LoanRow) => {
    if (!editing) return;
    const name = editing.name.trim();
    if (!name) {
      alert('El nombre no puede estar vacío');
      return;
    }
    return runOnce(async () => {
      const response = await fetch(`/api/loans/${loan.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        alert(error.error ?? 'Error al cambiar el nombre');
        return;
      }
      setEditing(null);
      router.refresh();
    });
  };

  const runOnce = async (task: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await task();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const handleUpload = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    return runOnce(async () => {
      const response = await fetch('/api/loans', { method: 'POST', body });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        alert(error.error ?? 'Error al guardar el préstamo');
        return;
      }
      form.reset();
      router.refresh();
    });
  };

  const handlePrepayment = (event: FormEvent<HTMLFormElement>, loan: LoanRow) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    return runOnce(async () => {
      const response = await fetch(`/api/loans/${loan.id}/prepayments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: data.get('date'), amount: data.get('amount') }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        alert(error.error ?? 'Error al registrar la amortización');
        return;
      }
      form.reset();
      router.refresh();
    });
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

  const handleAssignInterest = (candidate: InterestCandidate) => {
    const loanId = chosen[candidate.id];
    if (!loanId) {
      alert('Elige el préstamo al que corresponde');
      return;
    }
    return runOnce(async () => {
      const response = await fetch(`/api/loans/${loanId}/interest-payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transactionId: candidate.id }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        alert(error.error ?? 'Error al asignar el pago');
        return;
      }
      router.refresh();
    });
  };

  const handleRemoveInterest = async (loan: LoanRow, payment: LoanInterestPaymentRow) => {
    if (!confirm(`¿Quitar el pago de intereses de ${eur.format(payment.amount)} del ${payment.date}?`)) return;
    const response = await fetch(`/api/loans/${loan.id}/interest-payments/${payment.id}`, { method: 'DELETE' });
    if (!response.ok) {
      alert('Error al quitar el pago');
      return;
    }
    router.refresh();
  };

  const handleDelete = async (loan: LoanRow) => {
    if (!confirm(`¿Borrar el préstamo "${loan.name}" y sus amortizaciones?`)) return;
    const response = await fetch(`/api/loans/${loan.id}`, { method: 'DELETE' });
    if (!response.ok) {
      alert('Error al borrar el préstamo');
      return;
    }
    router.refresh();
  };

  const groups = groupLoansByLender(loans);

  return (
    <div className="space-y-6">
      <form onSubmit={handleUpload} className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-4">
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
          <p className="text-xs text-gray-500 mt-2">Se leen capital, tipo, fecha y plazo del contrato.</p>
        </div>
        <div className="md:col-span-2 flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Upload className="w-4 h-4" />
            {busy ? 'Procesando…' : 'Subir contrato'}
          </button>
        </div>
      </form>

      {candidates.length > 0 && (
        <div className="bg-white rounded-xl border border-amber-200 shadow-sm p-6">
          <p className="text-sm font-semibold text-gray-900">Movimientos de intereses sin asignar</p>
          <p className="text-xs text-gray-500 mt-1">
            Cargos del banco con concepto de intereses. Elige a qué préstamo corresponden para contar los pagos.
          </p>
          <ul className="mt-4 divide-y divide-gray-200 text-sm">
            {candidates.map((c) => (
              <li key={c.id} className="py-2 flex flex-wrap items-center justify-between gap-3">
                <span>
                  {c.date} · {eur.format(c.amount)} · <span className="text-gray-600">{c.description}</span>
                </span>
                <span className="flex items-center gap-2">
                  <select
                    value={chosen[c.id] ?? ''}
                    onChange={(event) => setChosen({ ...chosen, [c.id]: event.target.value })}
                    className={inputClass}
                  >
                    <option value="">Préstamo…</option>
                    {loanOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.name}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => handleAssignInterest(c)}
                    disabled={busy}
                    className="px-3 py-2 text-sm bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Asignar
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {loans.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <p className="text-gray-600">Todavía no hay préstamos personales registrados</p>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => {
            const sum = (pick: (l: LoanRow) => number) => round2(group.loans.reduce((total, l) => total + pick(l), 0));
            return (
              <div key={group.key} className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-6 py-4 bg-gray-50 border-b border-gray-200">
                  <p className="text-lg font-semibold text-gray-900">{group.label}</p>
                  <p className="text-xs text-gray-500">
                    {group.loans.length} {group.loans.length === 1 ? 'préstamo' : 'préstamos'}
                  </p>
                  <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50 p-4">
                    <p className="text-xs font-semibold text-indigo-800 uppercase">Total a pagar a {group.label} (acumulado hasta hoy)</p>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-2">
                      <div>
                        <p className="text-xs text-gray-500 uppercase">Intereses devengados</p>
                        <p className="font-semibold text-gray-900">{eur.format(sum((l) => l.accruedToDate))}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 uppercase">Ya pagados</p>
                        <p className="font-semibold text-gray-900">{eur.format(sum((l) => l.paidTotal))}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 uppercase">Pendiente de pagar</p>
                        <p className="text-lg font-bold text-indigo-900">{eur.format(sum((l) => l.owedToDate))}</p>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-3">
                    <div>
                      <p className="text-xs text-gray-500 uppercase">Capital inicial</p>
                      <p className="font-semibold text-gray-900">{eur.format(sum((l) => l.principal))}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 uppercase">Pendiente hoy</p>
                      <p className="font-semibold text-gray-900">{eur.format(sum((l) => l.pendingPrincipal))}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 uppercase">Intereses {currentYear}</p>
                      <p className="font-semibold text-gray-900">{eur.format(sum((l) => l.current.interest))}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 uppercase">Pagados {currentYear}</p>
                      <p className="font-semibold text-gray-900">{eur.format(sum((l) => l.current.paid))}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 uppercase">Pendientes de pago {currentYear}</p>
                      <p className="font-semibold text-gray-900">
                        {eur.format(sum((l) => l.current.interest - l.current.paid))}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="divide-y divide-gray-200">
          {group.loans.map((loan) => {
            const interestPending = round2(loan.current.interest - loan.current.paid);
            const amortizedCurrent = round2(loan.principal - loan.current.endingPrincipal);
            return (
              <div key={loan.id} className="overflow-hidden">
                <div className="p-6 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    {editing?.id === loan.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          value={editing.name}
                          onChange={(event) => setEditing({ id: loan.id, name: event.target.value })}
                          className={`${inputClass} w-72`}
                          autoFocus
                        />
                        <button
                          onClick={() => handleRename(loan)}
                          disabled={busy}
                          className="px-3 py-2 text-sm bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50"
                        >
                          Guardar
                        </button>
                        <button onClick={() => setEditing(null)} className="px-3 py-2 text-sm text-gray-600 hover:underline">
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <p className="text-lg font-semibold text-gray-900">
                        {loan.name}
                        {loan.paidOff && (
                          <span className="ml-3 align-middle text-xs font-medium px-2 py-1 rounded-full bg-green-100 text-green-800">
                            Pagado
                          </span>
                        )}
                        <button
                          onClick={() => setEditing({ id: loan.id, name: loan.name })}
                          className="ml-3 align-middle text-sm font-normal text-indigo-700 hover:underline"
                        >
                          Editar nombre
                        </button>
                      </p>
                    )}
                    <p className="text-sm text-gray-500">
                      {loan.lender ?? 'Entidad no indicada'}
                      {loan.contractNumber ? ` · Contrato ${loan.contractNumber}` : ''}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      {loan.annualRate.toLocaleString('es-ES', { maximumFractionDigits: 4 })} % · {rateTypes[loan.rateType] ?? loan.rateType} ·
                      vencimiento {loan.maturityDate}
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
                    <p className="text-xs text-gray-500 uppercase">Pendiente 1/1/{currentYear}</p>
                    <p className="font-semibold text-gray-900">{eur.format(loan.startOfYearPending)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 uppercase">Pendiente hoy</p>
                    <p className="font-semibold text-gray-900">{eur.format(loan.pendingPrincipal)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 uppercase">Capital amortizado</p>
                    <p className="font-semibold text-gray-900">
                      {eur.format(loan.amortized)} de {eur.format(loan.principal)} ({pctFmt(loan.amortizedPct)} %)
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 uppercase">Intereses {currentYear}</p>
                    <p className="font-semibold text-gray-900">
                      {eur.format(loan.current.interest)} · pagados {eur.format(loan.current.paid)}
                    </p>
                  </div>
                </div>

                <div className="border-t border-gray-200 px-6 py-4">
                  <p className="text-sm font-medium text-gray-900">Año {currentYear}</p>
                  <div className="overflow-x-auto mt-3">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="text-left text-xs text-gray-500 uppercase">
                          <th className="py-2 pr-4 text-right">Intereses devengados</th>
                          <th className="py-2 pr-4 text-right">Intereses pagados</th>
                          <th className="py-2 pr-4 text-right">Intereses pendientes de pago</th>
                          <th className="py-2 pr-4 text-right">Amortizado en el año</th>
                          <th className="py-2 pr-4 text-right">Capital amortizado acumulado</th>
                          <th className="py-2 text-right">Capital pendiente a 31/12</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="py-2 pr-4 text-right">{eur.format(loan.current.interest)}</td>
                          <td className="py-2 pr-4 text-right">{eur.format(loan.current.paid)}</td>
                          <td className="py-2 pr-4 text-right">{eur.format(interestPending)}</td>
                          <td className="py-2 pr-4 text-right">{eur.format(loan.current.prepaid)}</td>
                          <td className="py-2 pr-4 text-right">
                            {eur.format(amortizedCurrent)} ({pctFmt((amortizedCurrent / loan.principal) * 100)} %)
                          </td>
                          <td className="py-2 text-right">{eur.format(loan.current.endingPrincipal)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <details className="border-t border-gray-200 px-6 py-4">
                  <summary className="cursor-pointer text-sm font-medium text-indigo-700">
                    Histórico ({loan.history.length} {loan.history.length === 1 ? 'año cerrado' : 'años cerrados'})
                  </summary>
                  {loan.history.length === 0 ? (
                    <p className="text-sm text-gray-500 mt-3">Todavía no hay años cerrados. Aparecerán al cambiar de año.</p>
                  ) : (
                    <div className="overflow-x-auto mt-3">
                      <table className="min-w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs text-gray-500 uppercase">
                            <th className="py-2 pr-4">Año</th>
                            <th className="py-2 pr-4 text-right">Intereses devengados</th>
                            <th className="py-2 pr-4 text-right">Intereses pagados</th>
                            <th className="py-2 pr-4 text-right">Intereses pendientes</th>
                            <th className="py-2 pr-4 text-right">Amortizado en el año</th>
                            <th className="py-2 text-right">Capital pendiente a 31/12</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {loan.history.map((y) => (
                            <tr key={y.year}>
                              <td className="py-2 pr-4 font-medium">{y.year}</td>
                              <td className="py-2 pr-4 text-right">{eur.format(y.interest)}</td>
                              <td className="py-2 pr-4 text-right">{eur.format(y.paid)}</td>
                              <td className="py-2 pr-4 text-right">{eur.format(round2(y.interest - y.paid))}</td>
                              <td className="py-2 pr-4 text-right">{eur.format(y.prepaid)}</td>
                              <td className="py-2 text-right">{eur.format(y.endingPrincipal)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </details>

                <div className="border-t border-gray-200 px-6 py-4">
                  <p className="text-sm font-medium text-gray-900">Pagos de intereses asignados</p>
                  {loan.interestPayments.length === 0 ? (
                    <p className="text-sm text-gray-500 mt-2">Ninguno. Asigna los movimientos desde la lista de arriba.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-gray-200 text-sm">
                      {loan.interestPayments.map((p) => (
                        <li key={p.id} className="py-2 flex items-center justify-between gap-4">
                          <span>
                            {p.date} · {eur.format(p.amount)}
                          </span>
                          <button onClick={() => handleRemoveInterest(loan, p)} className="text-red-600 hover:underline">
                            Quitar
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="border-t border-gray-200 px-6 py-4">
                  <p className="text-sm font-medium text-gray-900">Amortizaciones anticipadas</p>
                  {loan.prepayments.length === 0 ? (
                    <p className="text-sm text-gray-500 mt-2">Ninguna registrada.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-gray-200 text-sm">
                      {loan.prepayments.map((p) => (
                        <li key={p.id} className="py-2 flex items-center justify-between gap-4">
                          <span>
                            {p.date} · {eur.format(p.amount)}
                          </span>
                          <button onClick={() => handleDeletePrepayment(loan, p)} className="text-red-600 hover:underline">
                            Borrar
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <form onSubmit={(event) => handlePrepayment(event, loan)} className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Fecha</label>
                      <input name="date" type="date" required className={`${inputClass} w-full`} />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Importe</label>
                      <input name="amount" type="number" step="0.01" min="0.01" required className={`${inputClass} w-full`} />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {busy ? 'Procesando…' : 'Registrar amortización'}
                    </button>
                  </form>
                </div>
              </div>
            );
          })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const round2 = (value: number) => Math.round(value * 100) / 100;

// Clave de agrupación: mismo prestamista aunque cambien mayúsculas, tildes o espacios.
const lenderKey = (lender: string | null) =>
  (lender ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

function groupLoansByLender(loans: LoanRow[]) {
  const map = new Map<string, { key: string; label: string; loans: LoanRow[] }>();
  for (const loan of loans) {
    const key = lenderKey(loan.lender) || '__sin_entidad__';
    const group = map.get(key) ?? { key, label: loan.lender ?? 'Entidad no indicada', loans: [] };
    group.loans.push(loan);
    map.set(key, group);
  }
  return [...map.values()];
}
