import Link from 'next/link';
import { db } from '@/lib/db';
import { ContabilidadNav } from '@/components/accounting/contabilidad-nav';
import { buildBalanceSheet, getPyg, getTrialBalance, TrialRow } from '@/lib/accounting/reports';

export const dynamic = 'force-dynamic';

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

function Section({ title, rows, total }: { title: string; rows: TrialRow[]; total: number }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-gray-700 mb-2">{title}</h3>
      <table className="min-w-full text-sm">
        <tbody>
          {rows.map((row) => (
            <tr key={`${title}-${row.code}-${row.name}`} className="border-t border-gray-100">
              <td className="py-1 font-mono text-gray-500 w-20">{row.code}</td>
              <td className="py-1 text-gray-800">{row.name}</td>
              <td className="py-1 text-right whitespace-nowrap">{eur.format(row.balance)}</td>
            </tr>
          ))}
          <tr className="border-t border-gray-300 font-semibold">
            <td />
            <td className="py-1">Total {title.toLowerCase()}</td>
            <td className="py-1 text-right whitespace-nowrap">{eur.format(total)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' }) {
  const color = tone === 'good' ? 'text-green-700' : tone === 'bad' ? 'text-red-700' : 'text-gray-900';
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <p className="text-xs uppercase tracking-wide text-gray-500">{label}</p>
      <p className={`mt-1 text-xl font-bold ${color}`}>{value}</p>
    </div>
  );
}

export default async function BalancePage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const { year: yearParam } = await searchParams;
  const companyId = process.env.DEFAULT_COMPANY_ID!;
  const year = Number(yearParam) || 2026;
  const yearEnd = `${year}-12-31`;

  const trial = await getTrialBalance(companyId, yearEnd);
  const sheet = buildBalanceSheet(trial);
  const pyg = await getPyg(companyId, year);
  const cuadra = Math.abs(sheet.totalActivo - sheet.totalPasivoPatrimonio) < 0.01;
  const totalDebe = trial.reduce((sum, row) => sum + row.debit, 0);
  const totalHaber = trial.reduce((sum, row) => sum + row.credit, 0);
  const totalIngresos = pyg.ingresos.reduce((sum, line) => sum + line.amount, 0);
  const totalGastos = pyg.gastos.reduce((sum, line) => sum + line.amount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Balance y PyG</h1>
          <p className="text-gray-600 mt-2">Saldos a 31/12/{year}, calculados desde el libro diario</p>
        </div>
        <form method="get" className="flex gap-2 items-center">
          <input
            type="number"
            name="year"
            defaultValue={year}
            className="px-3 py-2 border border-gray-300 rounded-md w-28"
          />
          <button type="submit" className="px-4 py-2 bg-white border border-gray-300 rounded-md hover:bg-gray-50">
            Ver
          </button>
        </form>
      </div>

      <ContabilidadNav active="balance" />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi label="Total activo" value={eur.format(sheet.totalActivo)} />
        <Kpi label="Patrimonio neto y pasivo" value={eur.format(sheet.totalPasivoPatrimonio)} />
        <Kpi
          label="Resultado del ejercicio"
          value={eur.format(pyg.resultado)}
          tone={pyg.resultado >= 0 ? 'good' : 'bad'}
        />
        <Kpi label="Cuadre" value={cuadra ? 'Cuadra' : 'No cuadra'} tone={cuadra ? 'good' : 'bad'} />
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
        <h2 className="text-xl font-bold text-gray-900 mb-4">Cuenta de pérdidas y ganancias {year}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Ingresos</h3>
            <table className="min-w-full text-sm">
              <tbody>
                {pyg.ingresos.map((line) => (
                  <tr key={line.code} className="border-t border-gray-100">
                    <td className="py-1 font-mono text-gray-500 w-20">{line.code}</td>
                    <td className="py-1">{line.name}</td>
                    <td className="py-1 text-right whitespace-nowrap">{eur.format(line.amount)}</td>
                  </tr>
                ))}
                <tr className="border-t border-gray-300 font-semibold">
                  <td />
                  <td className="py-1">Total ingresos</td>
                  <td className="py-1 text-right whitespace-nowrap">{eur.format(totalIngresos)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Gastos</h3>
            <table className="min-w-full text-sm">
              <tbody>
                {pyg.gastos.map((line) => (
                  <tr key={line.code} className="border-t border-gray-100">
                    <td className="py-1 font-mono text-gray-500 w-20">{line.code}</td>
                    <td className="py-1">{line.name}</td>
                    <td className="py-1 text-right whitespace-nowrap">{eur.format(line.amount)}</td>
                  </tr>
                ))}
                <tr className="border-t border-gray-300 font-semibold">
                  <td />
                  <td className="py-1">Total gastos</td>
                  <td className="py-1 text-right whitespace-nowrap">{eur.format(totalGastos)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <p className="mt-6 text-right text-lg font-bold text-gray-900">
          Resultado del ejercicio {eur.format(pyg.resultado)}
        </p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-gray-900">Balance de situación</h2>
          <span className={`text-sm font-medium ${cuadra ? 'text-green-700' : 'text-red-700'}`}>
            {cuadra ? 'Cuadra' : 'No cuadra'}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="flex flex-col gap-6">
            <h3 className="text-lg font-semibold text-gray-900">Activo</h3>
            <Section
              title="Activo no corriente"
              rows={sheet.activoNoCorriente}
              total={sheet.activoNoCorriente.reduce((sum, row) => sum + row.balance, 0)}
            />
            <Section
              title="Activo corriente"
              rows={sheet.activoCorriente}
              total={sheet.activoCorriente.reduce((sum, row) => sum + row.balance, 0)}
            />
            <p className="mt-auto border-t-2 border-gray-900 pt-3 text-right font-bold text-gray-900">
              Total activo {eur.format(sheet.totalActivo)}
            </p>
          </div>
          <div className="flex flex-col gap-6">
            <h3 className="text-lg font-semibold text-gray-900">Patrimonio neto y pasivo</h3>
            <Section
              title="Patrimonio neto"
              rows={sheet.patrimonioNeto}
              total={sheet.patrimonioNeto.reduce((sum, row) => sum + row.balance, 0)}
            />
            <Section
              title="Pasivo no corriente"
              rows={sheet.pasivoNoCorriente}
              total={sheet.pasivoNoCorriente.reduce((sum, row) => sum + row.balance, 0)}
            />
            <Section
              title="Pasivo corriente"
              rows={sheet.pasivoCorriente}
              total={sheet.pasivoCorriente.reduce((sum, row) => sum + row.balance, 0)}
            />
            <p className="mt-auto border-t-2 border-gray-900 pt-3 text-right font-bold text-gray-900">
              Total patrimonio neto y pasivo {eur.format(sheet.totalPasivoPatrimonio)}
            </p>
          </div>
        </div>
      </div>

      <details className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
        <summary className="cursor-pointer text-xl font-bold text-gray-900">
          Sumas y saldos
          <span className="ml-3 text-xs font-normal text-gray-500">
            Debe {eur.format(totalDebe)} · Haber {eur.format(totalHaber)}
          </span>
        </summary>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 uppercase">
                <th className="py-1">Cuenta</th>
                <th className="py-1">Nombre</th>
                <th className="py-1 text-right">Debe</th>
                <th className="py-1 text-right">Haber</th>
                <th className="py-1 text-right">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {trial.map((row) => (
                <tr key={row.code} className="border-t border-gray-100">
                  <td className="py-1 font-mono text-gray-500">{row.code}</td>
                  <td className="py-1">{row.name}</td>
                  <td className="py-1 text-right whitespace-nowrap">{eur.format(row.debit)}</td>
                  <td className="py-1 text-right whitespace-nowrap">{eur.format(row.credit)}</td>
                  <td className="py-1 text-right whitespace-nowrap">{eur.format(row.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-gray-500">
          Para ver los asientos que forman cada saldo, consulta el{' '}
          <Link href="/dashboard/contabilidad/diario" className="text-indigo-600 hover:underline">
            libro diario
          </Link>
          .
        </p>
      </details>
    </div>
  );
}
