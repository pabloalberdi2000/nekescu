import { desc, eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { documents, movementDocuments } from '@/lib/db/schema';
import { DocumentsManager, DocumentRow } from '@/components/documents/documents-manager';

export const dynamic = 'force-dynamic';

export default async function DocumentosPage() {
  const companyId = process.env.DEFAULT_COMPANY_ID!;

  const rows = await db
    .select({
      document: documents,
      linkedCount: sql<number>`count(${movementDocuments.transactionId})::int`,
    })
    .from(documents)
    .leftJoin(movementDocuments, eq(movementDocuments.documentId, documents.id))
    .where(eq(documents.companyId, companyId))
    .groupBy(documents.id)
    .orderBy(desc(documents.createdAt));

  const data: DocumentRow[] = rows.map((row) => ({
    id: row.document.id,
    title: row.document.title,
    type: row.document.type,
    description: row.document.description,
    documentDate: row.document.documentDate ? row.document.documentDate.toISOString() : null,
    hasPdf: Boolean(row.document.pdfPath),
    linkedCount: row.linkedCount,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Documentos</h1>
        <p className="text-gray-600 mt-2">Justificantes que puedes vincular a movimientos bancarios</p>
      </div>
      <DocumentsManager documents={data} />
    </div>
  );
}
