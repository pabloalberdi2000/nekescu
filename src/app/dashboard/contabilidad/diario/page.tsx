import Link from 'next/link';
import { asc, desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { journalEntries, journalLines } from '@/lib/db/schema';
import { JournalManager, JournalEntryRow } from '@/components/accounting/journal-manager';
import { ContabilidadNav } from '@/components/accounting/contabilidad-nav';

export const dynamic = 'force-dynamic';

export default async function DiarioPage() {
  const companyId = process.env.DEFAULT_COMPANY_ID!;

  const entries = await db
    .select()
    .from(journalEntries)
    .where(eq(journalEntries.companyId, companyId))
    .orderBy(desc(journalEntries.entryDate), desc(journalEntries.createdAt));

  const lines = await db
    .select()
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalEntries.id, journalLines.entryId))
    .where(eq(journalEntries.companyId, companyId))
    .orderBy(asc(journalLines.accountCode));

  const rows: JournalEntryRow[] = entries.map((entry) => ({
    id: entry.id,
    entryDate: entry.entryDate.toISOString(),
    description: entry.description,
    source: entry.source,
    lines: lines
      .filter((row) => row.journal_lines.entryId === entry.id)
      .map((row) => ({
        id: row.journal_lines.id,
        accountCode: row.journal_lines.accountCode,
        accountName: row.journal_lines.accountName,
        debit: Number(row.journal_lines.debit),
        credit: Number(row.journal_lines.credit),
      })),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Libro diario</h1>
        <p className="text-gray-600 mt-2">Asientos generados desde movimientos, facturas y apertura, más los manuales</p>
      </div>
      <ContabilidadNav active="diario" />
      <JournalManager entries={rows} />
    </div>
  );
}
