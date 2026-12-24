import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankTransactions, contacts, invoices, properties, reconciliations } from '@/lib/db/schema';
import { NewReceivedInvoice } from '@/components/invoices/new-received-invoice';
import { ReceivedInvoicesTable, ReceivedInvoiceRow } from '@/components/invoices/received-invoices-table';

export const dynamic = 'force-dynamic';

export default async function FacturasRecibidasPage() {
  const companyId = process.env.DEFAULT_COMPANY_ID!;

  const suppliers = await db
    .select()
    .from(contacts)
    .where(and(eq(contacts.companyId, companyId), eq(contacts.type, 'supplier')))
    .orderBy(asc(contacts.name));
  const propertyRows = await db
    .select()
    .from(properties)
    .where(eq(properties.companyId, companyId))
    .orderBy(asc(properties.name));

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

  const data: ReceivedInvoiceRow[] = rows
    .filter((row) => row.invoice.type === 'received')
    .map((row) => ({
      id: row.invoice.id,
      issueDate: row.invoice.issueDate.toISOString(),
      series: row.invoice.series,
      invoiceNumber: row.invoice.invoiceNumber,
      dueDate: row.invoice.dueDate ? row.invoice.dueDate.toISOString() : null,
      subtotal: row.invoice.subtotal,
      vatAmount: row.invoice.vatAmount,
      status: row.invoice.status ?? 'pending',
      number: [row.invoice.series, row.invoice.invoiceNumber].filter(Boolean).join('-'),
      supplierName: row.supplierName,
      supplierNif: row.supplierNif,
      concept: row.invoice.concept,
      total: row.invoice.total ?? '0.00',
      movementDate: row.movementDate ? row.movementDate.toISOString() : null,
      movementAmount: row.movementAmount
        ? Number(row.movementAmount) * (row.movementType === 'credit' ? 1 : -1)
        : null,
      hasPdf: Boolean(row.invoice.pdfPath),
    }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Facturas Recibidas</h1>
        <p className="text-gray-600 mt-2">Facturas de proveedores recibidas por correo</p>
      </div>

      <div className="flex justify-end">
        <NewReceivedInvoice companyId={companyId} suppliers={suppliers} properties={propertyRows} />
      </div>

      {data.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No hay facturas recibidas</h3>
          <p className="text-gray-600">Las facturas de los correos de gastos aparecerán aquí</p>
        </div>
      ) : (
        <ReceivedInvoicesTable rows={data} />
      )}
    </div>
  );
}
