import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankAccounts, bankTransactions, contacts, documents, invoices, movementDocuments, properties, reconciliations } from '@/lib/db/schema';
import { StatementUpload } from '@/components/bank/statement-upload';
import { AccountSelector } from '@/components/bank/account-selector';
import { MovementsTable, MovementRow, InvoiceOption } from '@/components/bank/movements-table';

export const dynamic = 'force-dynamic';

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

export default async function MovimientosPage({
  searchParams,
}: {
  searchParams: Promise<{ account?: string }>;
}) {
  const { account: accountId } = await searchParams;
  const companyId = process.env.DEFAULT_COMPANY_ID!;

  const accounts = await db.select().from(bankAccounts).orderBy(asc(bankAccounts.name));
  const preferred = accounts.find((account) => /nekescu/i.test(account.name)) ?? accounts[0];
  const selected = accounts.find((account) => account.id === accountId) ?? preferred;

  const linkedDocuments = selected
    ? await db
        .select({ transactionId: movementDocuments.transactionId, id: documents.id, title: documents.title })
        .from(movementDocuments)
        .innerJoin(documents, eq(documents.id, movementDocuments.documentId))
        .innerJoin(bankTransactions, eq(bankTransactions.id, movementDocuments.transactionId))
        .where(eq(bankTransactions.accountId, selected.id))
    : [];

  const allDocuments = await db
    .select({ id: documents.id, title: documents.title })
    .from(documents)
    .where(eq(documents.companyId, companyId))
    .orderBy(desc(documents.createdAt));

  const tenantRows = await db
    .select({ id: contacts.id, name: contacts.name, nif: contacts.nif })
    .from(contacts)
    .where(and(eq(contacts.companyId, companyId), eq(contacts.type, 'tenant')))
    .orderBy(asc(contacts.name));

  const propertyRows = await db
    .select({ id: properties.id, name: properties.name })
    .from(properties)
    .where(eq(properties.companyId, companyId))
    .orderBy(asc(properties.name));

  const TBAI_SERIES = 'TB-2026-F';
  const seriesRows = await db
    .select({ number: invoices.invoiceNumber })
    .from(invoices)
    .where(and(eq(invoices.companyId, companyId), eq(invoices.type, 'issued'), eq(invoices.series, TBAI_SERIES)));
  const nextNumber = String(
    Math.max(0, ...seriesRows.map((row) => parseInt(row.number ?? '0', 10)).filter(Number.isFinite)) + 1
  );

  const movementRows: MovementRow[] = selected
    ? (
        await db
          .select({
            movement: bankTransactions,
            invoiceId: invoices.id,
            invoiceType: invoices.type,
            invoiceNumber: invoices.invoiceNumber,
            invoiceSeries: invoices.series,
            invoiceConcept: invoices.concept,
            invoiceTotal: invoices.total,
          })
          .from(bankTransactions)
          .leftJoin(reconciliations, eq(reconciliations.transactionId, bankTransactions.id))
          .leftJoin(invoices, eq(invoices.id, reconciliations.invoiceId))
          .where(eq(bankTransactions.accountId, selected.id))
          .orderBy(desc(bankTransactions.transactionDate), desc(bankTransactions.createdAt))
      ).map((row) => ({
        id: row.movement.id,
        date: row.movement.transactionDate.toISOString(),
        description: row.movement.description,
        type: row.movement.type,
        amount: row.movement.amount,
        balanceAfter: row.movement.balanceAfter,
        note: row.movement.notes,
        invoiceNotRequired: row.movement.invoiceNotRequired,
        documents: linkedDocuments.filter((doc) => doc.transactionId === row.movement.id).map((doc) => ({ id: doc.id, title: doc.title })),
        invoice: row.invoiceId
          ? {
              id: row.invoiceId,
              type: row.invoiceType!,
              number: row.invoiceNumber,
              series: row.invoiceSeries,
              concept: row.invoiceConcept,
              total: row.invoiceTotal!,
            }
          : null,
      }))
    : [];

  // Facturas con su receptor (en emitidas, el inquilino; en recibidas, el proveedor) y si ya tienen movimiento.
  const invoiceRows = await db
    .select({
      invoice: invoices,
      contactName: contacts.name,
      linkedTransactionId: reconciliations.transactionId,
    })
    .from(invoices)
    .leftJoin(contacts, eq(contacts.id, invoices.contactId))
    .leftJoin(reconciliations, eq(reconciliations.invoiceId, invoices.id))
    .where(eq(invoices.companyId, companyId))
    .orderBy(desc(invoices.issueDate));

  const invoiceOptions: InvoiceOption[] = invoiceRows.map(({ invoice, contactName, linkedTransactionId }) => ({
    id: invoice.id,
    type: invoice.type,
    number: invoice.invoiceNumber,
    series: invoice.series,
    concept: invoice.concept,
    total: invoice.total ?? '0.00',
    issueDate: invoice.issueDate.toISOString(),
    contactName: contactName ?? null,
    linked: Boolean(linkedTransactionId),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Movimientos Bancarios</h1>
        <p className="text-gray-600 mt-2">Selecciona una cuenta para ver sus movimientos y vincularlos a facturas</p>
      </div>

      {accounts.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <p className="text-gray-600">Primero crea una cuenta en Tesorería → Cuentas</p>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <AccountSelector
            accounts={accounts.map((account) => ({
              id: account.id,
              name: account.name,
              bankName: account.bankName,
              iban: account.iban,
            }))}
            selectedId={selected?.id}
          />
          <StatementUpload accountId={selected?.id} />
        </div>
      )}

      {selected && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-500">{selected.name}</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">
              {selected.balance !== null ? eur.format(Number(selected.balance)) : 'Sin saldo'}
            </p>
          </div>
          <p className="text-sm text-gray-500">{movementRows.length} movimiento(s)</p>
        </div>
      )}

      {selected &&
        (movementRows.length === 0 ? (
          <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
            <p className="text-gray-600">Esta cuenta todavía no tiene movimientos</p>
          </div>
        ) : (
          <MovementsTable
          movements={movementRows}
          invoices={invoiceOptions}
          allDocuments={allDocuments}
          tenants={tenantRows}
          properties={propertyRows}
          defaultSeries={TBAI_SERIES}
          defaultNumber={nextNumber}
        />
        ))}
    </div>
  );
}
