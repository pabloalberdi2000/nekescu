'use client';

import { FormEvent, useRef, useState } from 'react';
import { lenderKey } from '@/lib/loans/lender-key';
import { useRouter } from 'next/navigation';
import { Upload } from 'lucide-react';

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
  remaining: number;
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
const pct = (value: number) => `${value.toLocaleString('es-ES', { maximumFractionDigits: 1 })} %`;
const round2 = (value: number) => Math.round(value * 100) / 100;

const inputClass =
  'px-3 py-2 border border-gray-300 rounded-md bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';
const buttonPrimary =
  'px-3 py-2 text-sm bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed';
const buttonLink = 'text-sm text-indigo-700 hover:underline';
const buttonDanger = 'text-sm text-red-600 hover:underline';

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

export function LoansManager({
  loans,
  currentYear,
  candidates,
}: {
  loans: LoanRow[];
  currentYear: number;
  candidates: InterestCandidate[];
}) {
  const router = useRouter();
  const [chosen, setChosen] = useState<Record<string, { lender: string; year: string; amount: string }>>({});
  const lenderOptions = [...new Map(loans.map((l) => [lenderKey(l.lender), l.lender ?? 'Entidad no indicada'])).entries()]
    .filter(([key]) => key !== '')
    .map(([key, label]) => ({ key, label }));
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  // Una sola petición de escritura a la vez: un doble clic no repite la operación.
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);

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

  const send = async (url: string, init: RequestInit, errorText: string) => {
    const response = await fetch(url, init);
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      alert(error.error ?? errorText);
      return false;
    }
    return true;
  };

  const handleUpload = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    return runOnce(async () => {
      if (await send('/api/loans', { method: 'POST', body }, 'Error al guardar el préstamo')) {
        form.reset();
        router.refresh();
      }
    });
  };

  const handleRename = (loan: LoanRow) => {
    if (!editing) return;
    const name = editing.name.trim();
    if (!name) return alert('El nombre no puede estar vacío');
    return runOnce(async () => {
      const ok = await send(
        `/api/loans/${loan.id}`,
        { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) },
        'Error al cambiar el nombre'
      );
      if (ok) {
        setEditing(null);
        router.refresh();
      }
    });
  };

  const handlePrepayment = (event: FormEvent<HTMLFormElement>, loan: LoanRow) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    return runOnce(async () => {
      const ok = await send(
        `/api/loans/${loan.id}/prepayments`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ date: data.get('date'), amount: data.get('amount') }),
        },
        'Error al registrar la amortización'
      );
      if (ok) {
        form.reset();
        router.refresh();
      }
    });
  };

  const handleDeletePrepayment = (loan: LoanRow, p: LoanPrepaymentRow) => {
    if (!confirm(`¿Borrar la amortización de ${eur.format(p.amount)} del ${p.date}?`)) return;
    return runOnce(async () => {
      if (await send(`/api/loans/${loan.id}/prepayments/${p.id}`, { method: 'DELETE' }, 'Error al borrar')) router.refresh();
    });
  };

  const handleAssignInterest = (candidate: InterestCandidate) => {
    const pick = chosen[candidate.id] ?? { lender: '', year: '', amount: '' };
    if (!pick.lender) return alert('Elige el prestamista al que corresponde');
    const interestYear = Number(pick.year) || Number(candidate.date.slice(0, 4));
    const amount = pick.amount === '' ? candidate.remaining : Number(pick.amount);
    if (!(amount > 0)) return alert('El importe debe ser mayor que 0');
    return runOnce(async () => {
      const ok = await send(
        `/api/loans/interest-payments`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ transactionId: candidate.id, lender: pick.lender, interestYear, amount }),
        },
        'Error al asignar el pago'
      );
      if (ok) {
        setChosen((prev) => {
          const next = { ...prev };
          delete next[candidate.id];
          return next;
        });
        router.refresh();
      }
    });
  };

  const handleRemoveInterest = (loan: LoanRow, p: LoanInterestPaymentRow) => {
    if (!confirm(`¿Quitar el pago de intereses de ${eur.format(p.amount)} del ${p.date}?`)) return;
    return runOnce(async () => {
      if (await send(`/api/loans/${loan.id}/interest-payments/${p.id}`, { method: 'DELETE' }, 'Error al quitar')) router.refresh();
    });
  };

  const handleDelete = (loan: LoanRow) => {
    if (!confirm(`¿Borrar el préstamo "${loan.name}" y sus amortizaciones?`)) return;
    return runOnce(async () => {
      if (await send(`/api/loans/${loan.id}`, { method: 'DELETE' }, 'Error al borrar el préstamo')) router.refresh();
    });
  };

  const groups = groupLoansByLender(loans);

  return (
    <div className="space-y-6">
      <form onSubmit={handleUpload} className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-center gap-3">
        <input
          name="file"
          type="file"
          accept="application/pdf"
          required
          className="text-sm text-gray-700 file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200"
        />
        <button type="submit" disabled={busy} className={`${buttonPrimary} flex items-center gap-2`}>
          <Upload className="w-4 h-4" />
          {busy ? 'Procesando…' : 'Subir contrato'}
        </button>
      </form>

      {candidates.length > 0 && (
        <details className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <summary className="cursor-pointer text-sm font-medium text-amber-900">
            {candidates.length} {candidates.length === 1 ? 'movimiento de intereses' : 'movimientos de intereses'} sin asignar
          </summary>
          <ul className="mt-3 divide-y divide-amber-200 text-sm">
            {candidates.map((c) => (
              <li key={c.id} className="py-2 flex flex-wrap items-center justify-between gap-3">
                <span>
                  {c.date} · <strong>{eur.format(c.amount)}</strong>
                  {c.remaining < c.amount && <> (quedan {eur.format(c.remaining)})</>} ·{' '}
                  <span className="text-gray-600">{c.description}</span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <select
                    value={chosen[c.id]?.lender ?? ''}
                    onChange={(event) =>
                      setChosen({ ...chosen, [c.id]: { year: chosen[c.id]?.year ?? '', amount: chosen[c.id]?.amount ?? '', lender: event.target.value } })
                    }
                    className={inputClass}
                  >
                    <option value="">Prestamista…</option>
                    {lenderOptions.map((option) => (
                      <option key={option.key} value={option.key}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    placeholder={String(Number(c.date.slice(0, 4)))}
                    value={chosen[c.id]?.year ?? ''}
                    onChange={(event) =>
                      setChosen({ ...chosen, [c.id]: { lender: chosen[c.id]?.lender ?? '', amount: chosen[c.id]?.amount ?? '', year: event.target.value } })
                    }
                    className={`${inputClass} w-24`}
                    title="Año de los intereses"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder={String(c.remaining)}
                    value={chosen[c.id]?.amount ?? ''}
                    onChange={(event) =>
                      setChosen({ ...chosen, [c.id]: { lender: chosen[c.id]?.lender ?? '', year: chosen[c.id]?.year ?? '', amount: event.target.value } })
                    }
                    className={`${inputClass} w-28`}
                    title="Importe a repartir (vacío = todo lo que quede)"
                  />
                  <button onClick={() => handleAssignInterest(c)} disabled={busy} className={buttonPrimary}>
                    Asignar
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {loans.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-gray-600">
          Todavía no hay préstamos. Sube un contrato para empezar.
        </div>
      ) : (
        groups.map((group) => {
          const sum = (pick: (l: LoanRow) => number) => round2(group.loans.reduce((total, l) => total + pick(l), 0));
          return (
            <section key={group.key} className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <header className="px-6 py-5 border-b border-gray-200">
                <p className="text-sm text-gray-500">Prestamista</p>
                <h2 className="text-lg font-semibold text-gray-900">{group.label}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
                  <Kpi label="Pendiente de pagar" value={eur.format(sum((l) => l.owedToDate))} emphasis />
                  <Kpi label="Capital pendiente" value={eur.format(sum((l) => l.pendingPrincipal))} />
                  <Kpi label={`Intereses ${currentYear}`} value={eur.format(sum((l) => l.current.interest))} />
                </div>
              </header>

              <ul className="divide-y divide-gray-200">
                {group.loans.map((loan) => (
                  <li key={loan.id} className="px-6 py-4">
                    {editing?.id === loan.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={editing.name}
                          onChange={(event) => setEditing({ id: loan.id, name: event.target.value })}
                          className={`${inputClass} w-80`}
                          autoFocus
                        />
                        <button onClick={() => handleRename(loan)} disabled={busy} className={buttonPrimary}>
                          Guardar
                        </button>
                        <button onClick={() => setEditing(null)} className="text-sm text-gray-600 hover:underline">
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900">
                            {loan.name}
                            {loan.paidOff && (
                              <span className="ml-2 text-xs font-medium px-2 py-0.5 rounded-full bg-green-100 text-green-800">Pagado</span>
                            )}
                          </p>
                          <p className="text-xs text-gray-500 mt-1">
                            {loan.annualRate.toLocaleString('es-ES', { maximumFractionDigits: 4 })} % · vence {loan.maturityDate}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-gray-500">Capital pendiente</p>
                          <p className="font-semibold text-gray-900">
                            {eur.format(loan.pendingPrincipal)} <span className="text-xs text-gray-500">de {eur.format(loan.principal)}</span>
                          </p>
                        </div>
                      </div>
                    )}

                    {editing?.id !== loan.id && (
                      <div className="mt-3">
                        <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                          <div className="h-2 bg-indigo-500" style={{ width: `${Math.min(100, loan.amortizedPct)}%` }} />
                        </div>
                        <p className="text-xs text-gray-500 mt-1">Amortizado {pct(loan.amortizedPct)}</p>
                      </div>
                    )}

                    <details className="mt-3">
                      <summary className="cursor-pointer text-sm text-indigo-700 hover:underline">Ver detalle</summary>
                      <div className="mt-4 space-y-5 text-sm">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <Kpi label={`Intereses ${currentYear}`} value={eur.format(loan.current.interest)} />
                          <Kpi label={`Pagados ${currentYear}`} value={eur.format(loan.current.paid)} />
                          <Kpi label="Pagados en total" value={eur.format(loan.paidTotal)} />
                          <Kpi label="Pendiente de pagar" value={eur.format(loan.owedToDate)} emphasis />
                        </div>

                        <Block title="Pagos de intereses">
                          {loan.interestPayments.length === 0 ? (
                            <p className="text-gray-500">Ninguno asignado.</p>
                          ) : (
                            <ul className="divide-y divide-gray-200">
                              {loan.interestPayments.map((p) => (
                                <li key={p.id} className="py-2 flex justify-between gap-4">
                                  <span>
                                    {p.date} · {eur.format(p.amount)}
                                  </span>
                                  <button onClick={() => handleRemoveInterest(loan, p)} className={buttonDanger}>
                                    Quitar
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </Block>

                        <Block title="Amortizaciones anticipadas">
                          {loan.prepayments.length === 0 ? (
                            <p className="text-gray-500">Ninguna registrada.</p>
                          ) : (
                            <ul className="divide-y divide-gray-200">
                              {loan.prepayments.map((p) => (
                                <li key={p.id} className="py-2 flex justify-between gap-4">
                                  <span>
                                    {p.date} · {eur.format(p.amount)}
                                  </span>
                                  <button onClick={() => handleDeletePrepayment(loan, p)} className={buttonDanger}>
                                    Borrar
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                          <form onSubmit={(event) => handlePrepayment(event, loan)} className="mt-3 flex flex-wrap items-end gap-3">
                            <input name="date" type="date" required className={inputClass} />
                            <input name="amount" type="number" step="0.01" min="0.01" placeholder="Importe" required className={`${inputClass} w-36`} />
                            <button type="submit" disabled={busy} className={buttonPrimary}>
                              Añadir amortización
                            </button>
                          </form>
                        </Block>

                        <Block title="Historial por año">
                          {loan.history.length === 0 ? (
                            <p className="text-gray-500">Sin años cerrados todavía.</p>
                          ) : (
                            <table className="min-w-full">
                              <thead>
                                <tr className="text-left text-xs text-gray-500">
                                  <th className="py-1 pr-4">Año</th>
                                  <th className="py-1 pr-4 text-right">Intereses</th>
                                  <th className="py-1 pr-4 text-right">Pagados</th>
                                  <th className="py-1 text-right">Capital a 31/12</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-200">
                                {loan.history.map((y) => (
                                  <tr key={y.year}>
                                    <td className="py-2 pr-4">{y.year}</td>
                                    <td className="py-2 pr-4 text-right">{eur.format(y.interest)}</td>
                                    <td className="py-2 pr-4 text-right">{eur.format(y.paid)}</td>
                                    <td className="py-2 text-right">{eur.format(y.endingPrincipal)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </Block>

                        <div className="flex flex-wrap gap-4 pt-2 border-t border-gray-200">
                          <button onClick={() => setEditing({ id: loan.id, name: loan.name })} className={buttonLink}>
                            Editar nombre
                          </button>
                          <a href={`/api/loans/${loan.id}`} target="_blank" rel="noreferrer" className={buttonLink}>
                            Ver contrato
                          </a>
                          <button onClick={() => handleDelete(loan)} className={buttonDanger}>
                            Borrar préstamo
                          </button>
                        </div>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}

function Kpi({ label, value, emphasis = false }: { label: string; value: string; emphasis?: boolean }) {
  return (
    <div>
      <p className="text-xs text-gray-500">{label}</p>
      <p className={emphasis ? 'text-xl font-bold text-indigo-900' : 'font-semibold text-gray-900'}>{value}</p>
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-gray-700 uppercase tracking-wide mb-2">{title}</p>
      {children}
    </div>
  );
}
