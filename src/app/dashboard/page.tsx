import { createServerClient } from '@/lib/supabase/server';
import Link from 'next/link';
import { db } from '@/lib/db';
import { properties, invoices, bankAccounts } from '@/lib/db/schema';
import { eq, count, and, asc } from 'drizzle-orm';
import { Building2, FileText, Euro, TrendingUp } from 'lucide-react';
import { getRatios } from '@/lib/accounting/ratios';

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const pct = (value: number | null) => (value === null ? '—' : `${value.toLocaleString('es-ES', { maximumFractionDigits: 2 })} %`);

export default async function DashboardPage() {
  const supabase = await createServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    return null;
  }

  const companyId = session.user.user_metadata?.company_id;

  // Obtener métricas
  let propertiesCount = 0;
  let pendingInvoices = 0;

  if (companyId) {
    const [propertiesResult] = await db
      .select({ count: count() })
      .from(properties)
      .where(eq(properties.companyId, companyId));

    propertiesCount = propertiesResult?.count || 0;

    const [invoicesResult] = await db
      .select({ count: count() })
      .from(invoices)
      .where(
        and(
          eq(invoices.companyId, companyId),
          eq(invoices.status, 'pending')
        )
      );

    pendingInvoices = invoicesResult?.count || 0;
  }

  const accounts = await db.select().from(bankAccounts).orderBy(asc(bankAccounts.name));
  const totalBalance = accounts.reduce((sum, account) => sum + Number(account.balance ?? 0), 0);

  const year = new Date().getFullYear();
  const ratios = companyId ? await getRatios(companyId, year) : null;

  return (
    <div className="space-y-8">
      {/* Banner de bienvenida */}
      <div className="bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-700 rounded-2xl p-8 text-white shadow-xl">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-bold mb-2">¡Bienvenido a NEKESCU!</h1>
            <p className="text-blue-100 text-lg">
              {session.user.email}
            </p>
            <p className="text-blue-200 mt-2 text-sm">
              Gestiona tu patrimonio inmobiliario de forma profesional
            </p>
          </div>
          <Link
            href="/dashboard/configuracion"
            className="px-6 py-3 bg-white text-blue-600 rounded-xl hover:bg-blue-50 text-sm font-semibold shadow-lg hover:shadow-xl transition-all duration-200"
          >
            Configurar
          </Link>
        </div>
      </div>

      <div>
        <h2 className="text-2xl font-bold text-gray-900">Panel de Control</h2>
        <p className="text-gray-600 mt-2">Resumen de tu actividad y métricas principales</p>
      </div>

      {/* Métricas principales */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-lg hover:shadow-xl transition-all duration-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-gray-600 uppercase tracking-wide">Inmuebles</p>
              <p className="text-4xl font-bold text-gray-900 mt-3">{propertiesCount}</p>
              <p className="text-xs text-gray-500 mt-2">Total de propiedades</p>
            </div>
            <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-blue-600 rounded-2xl flex items-center justify-center shadow-lg">
              <Building2 className="text-white" size={28} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-lg hover:shadow-xl transition-all duration-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-gray-600 uppercase tracking-wide">Facturas Pendientes</p>
              <p className="text-4xl font-bold text-gray-900 mt-3">{pendingInvoices}</p>
              <p className="text-xs text-gray-500 mt-2">Por cobrar</p>
            </div>
            <div className="w-16 h-16 bg-gradient-to-br from-yellow-500 to-orange-500 rounded-2xl flex items-center justify-center shadow-lg">
              <FileText className="text-white" size={28} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-lg hover:shadow-xl transition-all duration-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-gray-600 uppercase tracking-wide">Ingresos del Mes</p>
              <p className="text-4xl font-bold text-gray-900 mt-3">0,00 €</p>
              <p className="text-xs text-gray-500 mt-2">Mes actual</p>
            </div>
            <div className="w-16 h-16 bg-gradient-to-br from-green-500 to-emerald-600 rounded-2xl flex items-center justify-center shadow-lg">
              <Euro className="text-white" size={28} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-lg hover:shadow-xl transition-all duration-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-gray-600 uppercase tracking-wide">Crecimiento</p>
              <p className="text-4xl font-bold text-gray-900 mt-3">+0%</p>
              <p className="text-xs text-gray-500 mt-2">vs mes anterior</p>
            </div>
            <div className="w-16 h-16 bg-gradient-to-br from-purple-500 to-pink-600 rounded-2xl flex items-center justify-center shadow-lg">
              <TrendingUp className="text-white" size={28} />
            </div>
          </div>
        </div>
      </div>

      {/* Ratios financieros */}
      {ratios && (
        <div className="bg-white rounded-2xl border border-gray-200 p-8 shadow-lg space-y-6">
          <div>
            <h3 className="text-xl font-bold text-gray-900">Ratios financieros {ratios.year}</h3>
            <p className="text-sm text-gray-600 mt-1">
              Sociedad: EBITDA, EBIT y resultado antes de impuestos. ROI por vivienda = resultado neto / precio de compra.
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              { label: 'Ingresos', value: ratios.income },
              { label: 'EBITDA', value: ratios.ebitda },
              { label: 'Amortización', value: ratios.amortization },
              { label: 'EBIT', value: ratios.ebit },
              { label: 'Resultado antes de impuestos', value: ratios.resultBeforeTax },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-gray-200 p-4">
                <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide">{item.label}</p>
                <p className="text-xl font-bold text-gray-900 mt-2">{eur.format(item.value)}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-500">
            Intereses financieros: {eur.format(ratios.interest)} (incluye préstamos particulares). Gastos sin vivienda repartidos: {eur.format(ratios.sharedExpenses)}.
          </p>

          {ratios.properties.length === 0 ? (
            <p className="text-gray-600">No hay viviendas registradas.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-600 border-b">
                    <th className="py-2 pr-4">Vivienda</th>
                    <th className="py-2 pr-4 text-right">Alquileres</th>
                    <th className="py-2 pr-4 text-right">Gastos propios</th>
                    <th className="py-2 pr-4 text-right">Intereses hip.</th>
                    <th className="py-2 pr-4 text-right">Amortización</th>
                    <th className="py-2 pr-4 text-right">Gastos reparto</th>
                    <th className="py-2 pr-4 text-right">Resultado neto</th>
                    <th className="py-2 pr-4 text-right">Precio compra</th>
                    <th className="py-2 text-right">ROI</th>
                  </tr>
                </thead>
                <tbody>
                  {ratios.properties.map((p) => (
                    <tr key={p.id} className="border-b last:border-0">
                      <td className="py-2 pr-4 font-medium text-gray-900">{p.name}</td>
                      <td className="py-2 pr-4 text-right">{eur.format(p.rent)}</td>
                      <td className="py-2 pr-4 text-right">{eur.format(p.ownExpenses)}</td>
                      <td className="py-2 pr-4 text-right">{eur.format(p.mortgageInterest)}</td>
                      <td className="py-2 pr-4 text-right">{eur.format(p.amortization)}</td>
                      <td className="py-2 pr-4 text-right">{eur.format(p.sharedExpenses)}</td>
                      <td className="py-2 pr-4 text-right font-semibold">{eur.format(p.netResult)}</td>
                      <td className="py-2 pr-4 text-right">{eur.format(p.base)}</td>
                      <td className="py-2 text-right font-semibold">{pct(p.roi)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Saldos de cuentas */}
      <div className="bg-white rounded-2xl border border-gray-200 p-8 shadow-lg">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-bold text-gray-900">Saldos de cuentas</h3>
          {accounts.length > 0 && (
            <p className="text-sm text-gray-600">
              Total: <span className="font-bold text-gray-900">{eur.format(totalBalance)}</span>
            </p>
          )}
        </div>
        {accounts.length === 0 ? (
          <p className="text-gray-600">
            No hay cuentas creadas.{' '}
            <Link href="/dashboard/tesoreria/cuentas" className="text-blue-600 hover:underline">
              Crear cuenta
            </Link>
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {accounts.map((account) => (
              <Link
                key={account.id}
                href={`/dashboard/tesoreria/movimientos?account=${account.id}`}
                className="block p-5 border-2 border-gray-200 rounded-xl hover:border-blue-400 hover:bg-blue-50 transition-all duration-200"
              >
                <p className="text-sm font-semibold text-gray-600">{account.name}</p>
                <p className="text-xs text-gray-500 font-mono mt-1">•••• {account.iban.slice(-4)}</p>
                <p className="text-2xl font-bold text-gray-900 mt-3">
                  {account.balance !== null ? eur.format(Number(account.balance)) : 'Sin saldo'}
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Acciones rápidas */}
      <div className="bg-white rounded-2xl border border-gray-200 p-8 shadow-lg">
        <h3 className="text-xl font-bold text-gray-900 mb-6">Acciones Rápidas</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Link
            href="/dashboard/inmuebles"
            className="group flex items-center gap-4 p-6 border-2 border-gray-200 rounded-xl hover:border-blue-400 hover:bg-blue-50 transition-all duration-200"
          >
            <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl flex items-center justify-center shadow-md group-hover:shadow-lg transition-all duration-200">
              <Building2 className="text-white" size={24} />
            </div>
            <div>
              <p className="font-semibold text-gray-900 text-lg">Gestionar Inmuebles</p>
              <p className="text-sm text-gray-600 mt-1">Ver y editar propiedades</p>
            </div>
          </Link>

          <Link
            href="/dashboard/facturacion/emitidas"
            className="group flex items-center gap-4 p-6 border-2 border-gray-200 rounded-xl hover:border-green-400 hover:bg-green-50 transition-all duration-200"
          >
            <div className="w-14 h-14 bg-gradient-to-br from-green-500 to-emerald-600 rounded-xl flex items-center justify-center shadow-md group-hover:shadow-lg transition-all duration-200">
              <FileText className="text-white" size={24} />
            </div>
            <div>
              <p className="font-semibold text-gray-900 text-lg">Nueva Factura</p>
              <p className="text-sm text-gray-600 mt-1">Emitir factura con TicketBAI</p>
            </div>
          </Link>

          <Link
            href="/dashboard/tesoreria/cuentas"
            className="group flex items-center gap-4 p-6 border-2 border-gray-200 rounded-xl hover:border-purple-400 hover:bg-purple-50 transition-all duration-200"
          >
            <div className="w-14 h-14 bg-gradient-to-br from-purple-500 to-pink-600 rounded-xl flex items-center justify-center shadow-md group-hover:shadow-lg transition-all duration-200">
              <Euro className="text-white" size={24} />
            </div>
            <div>
              <p className="font-semibold text-gray-900 text-lg">Tesorería</p>
              <p className="text-sm text-gray-600 mt-1">Gestionar cuentas bancarias</p>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}
