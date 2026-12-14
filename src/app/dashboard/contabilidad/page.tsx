import { desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { accountingDocuments } from '@/lib/db/schema';
import { AccountingDocumentsManager, AccountingDocumentRow } from '@/components/accounting/accounting-documents-manager';
import { ContabilidadNav } from '@/components/accounting/contabilidad-nav';

export const dynamic = 'force-dynamic';

export default async function ContabilidadPage() {
  const companyId = process.env.DEFAULT_COMPANY_ID!;

  const rows = await db
    .select()
    .from(accountingDocuments)
    .where(eq(accountingDocuments.companyId, companyId))
    .orderBy(desc(accountingDocuments.fiscalYear), desc(accountingDocuments.createdAt));

  const documents: AccountingDocumentRow[] = rows.map((row) => ({
    id: row.id,
    fiscalYear: row.fiscalYear,
    kind: row.kind,
    fileName: row.fileName,
    createdAt: row.createdAt ? row.createdAt.toISOString() : null,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Contabilidad</h1>
        <p className="text-gray-600 mt-2">Balances y cuentas de pérdidas y ganancias por ejercicio</p>
      </div>
      <ContabilidadNav active="documentos" />
      <AccountingDocumentsManager documents={documents} defaultYear={new Date().getFullYear()} />
    </div>
  );
}
