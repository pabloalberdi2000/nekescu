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

export default async function BalancePage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const { year: yearParam } = await searchParams;
  const companyId = process.env.DEFAULT_COMPANY_ID!;
  const year = Number(yearParam) || 2026;
  const yearEnd = new Date(`${year}-12-31`);

  const trial = await getTrialBalance(companyId, yearEnd);
  const sheet = buildBalanceSheet(trial);
  const pyg = await getPyg(companyId, year);
  const cuadra = Math.abs(sheet.totalActivo - sheet.totalPasivoPatrimonio) < 0.01;
  const totalDebe = trial.reduce((sum, row) => sum + row.debit, 0);
  const totalHaber = trial.reduce((sum, row) => sum + row.credit, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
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

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-8">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-gray-900">Balance de situación</h2>
            <span className={`text-sm font-medium ${cuadra ? 'text-green-700' : 'text-red-700'}`}>
              {cuadra ? 'Cuadra' : 'No cuadra'}
            </span>
          </div>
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
          <p className="text-right font-bold text-gray-900">Total activo {eur.format(sheet.totalActivo)}</p>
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
          <p className="text-right font-bold text-gray-900">
            Total patrimonio neto y pasivo {eur.format(sheet.totalPasivoPatrimonio)}
          </p>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Cuenta de pérdidas y ganancias {year}</h2>
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Ingresos</h3>
            <table className="min-w-full text-sm mb-4">
              <tbody>
                {pyg.ingresos.map((line) => (
                  <tr key={line.code} className="border-t border-gray-100">
                    <td className="py-1 font-mono text-gray-500 w-20">{line.code}</td>
                    <td className="py-1">{line.name}</td>
                    <td className="py-1 text-right">{eur.format(line.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Gastos</h3>
            <table className="min-w-full text-sm mb-4">
              <tbody>
                {pyg.gastos.map((line) => (
                  <tr key={line.code} className="border-t border-gray-100">
                    <td className="py-1 font-mono text-gray-500 w-20">{line.code}</td>
                    <td className="py-1">{line.name}</td>
                    <td className="py-1 text-right">{eur.format(line.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-right font-bold text-gray-900">Resultado del ejercicio {eur.format(pyg.resultado)}</p>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">Sumas y saldos</h2>
              <span className="text-xs text-gray-500">
                Debe {eur.format(totalDebe)} · Haber {eur.format(totalHaber)}
              </span>
            </div>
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
                    <td className="py-1 text-right">{eur.format(row.debit)}</td>
                    <td className="py-1 text-right">{eur.format(row.credit)}</td>
                    <td className="py-1 text-right">{eur.format(row.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-4 text-xs text-gray-500">
              Para ver los asientos que forman cada saldo, consulta el <Link href="/dashboard/contabilidad/diario" className="text-indigo-600 hover:underline">libro diario</Link>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
