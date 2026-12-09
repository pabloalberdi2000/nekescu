import { desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankTransactions, contacts, invoices, reconciliations } from '@/lib/db/schema';

export const dynamic = 'force-dynamic';

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const dateFormat = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC' });

export default async function FacturasRecibidasPage() {
  const companyId = process.env.DEFAULT_COMPANY_ID!;

  const rows = await db
    .select({
      invoice: invoices,
      supplierName: contacts.name,
      supplierNif: contacts.nif,
      movementDate: bankTransactions.transactionDate,
      movementAmount: bankTransactions.amount,
      movementType: bankTransactions.type,
    })
    .from(invoices)
    .leftJoin(contacts, eq(contacts.id, invoices.contactId))
    .leftJoin(reconciliations, eq(reconciliations.invoiceId, invoices.id))
    .leftJoin(bankTransactions, eq(bankTransactions.id, reconciliations.transactionId))
    .where(eq(invoices.companyId, companyId))
    .orderBy(desc(invoices.issueDate));

  const received = rows.filter((row) => row.invoice.type === 'received');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Facturas Recibidas</h1>
        <p className="text-gray-600 mt-2">Facturas de proveedores recibidas por correo</p>
      </div>

      {received.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No hay facturas recibidas</h3>
          <p className="text-gray-600">Las facturas de los correos de gastos aparecerán aquí</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Fecha</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nº factura</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Proveedor</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Concepto</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Movimiento</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PDF</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {received.map((row) => (
                  <tr key={row.invoice.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {dateFormat.format(row.invoice.issueDate)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {[row.invoice.series, row.invoice.invoiceNumber].filter(Boolean).join('-') || '-'}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">
                      {row.supplierName ?? '-'}
                      {row.supplierNif && <span className="block text-xs text-gray-500">{row.supplierNif}</span>}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-700">{row.invoice.concept || '-'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-gray-900 text-right">
                      {eur.format(Number(row.invoice.total))}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      {row.movementDate ? (
                        <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">
                          {dateFormat.format(row.movementDate)} · {eur.format(Number(row.movementAmount) * (row.movementType === 'credit' ? 1 : -1))}
                        </span>
                      ) : (
                        <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                          Sin movimiento
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      {row.invoice.pdfPath ? (
                        <a
                          href={`/api/invoices/${row.invoice.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-indigo-600 hover:underline"
                        >
                          Ver PDF
                        </a>
                      ) : (
                        '-'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
