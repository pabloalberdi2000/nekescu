import { asc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { mortgages, properties } from '@/lib/db/schema';
import { MortgagesManager, MortgageRow, PropertyOption } from '@/components/accounting/mortgages-manager';

export const dynamic = 'force-dynamic';

export default async function HipotecasPage() {
  const companyId = process.env.DEFAULT_COMPANY_ID!;

  const rows = await db
    .select({ mortgage: mortgages, propertyName: properties.name })
    .from(mortgages)
    .leftJoin(properties, eq(properties.id, mortgages.propertyId))
    .where(eq(mortgages.companyId, companyId))
    .orderBy(asc(mortgages.name));

  const propertyRows: PropertyOption[] = (
    await db.select({ id: properties.id, name: properties.name }).from(properties).where(eq(properties.companyId, companyId)).orderBy(asc(properties.name))
  );

  const data: MortgageRow[] = rows.map((row) => ({
    id: row.mortgage.id,
    name: row.mortgage.name,
    loanNumber: row.mortgage.loanNumber,
    propertyName: row.propertyName,
    accountCode: row.mortgage.accountCode,
    accountName: row.mortgage.accountName,
    fileName: row.mortgage.fileName,
    hasFile: Boolean(row.mortgage.storagePath),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Hipotecas</h1>
        <p className="text-gray-600 mt-2">Préstamos hipotecarios con su cuadro de amortización</p>
      </div>
      <MortgagesManager mortgages={data} properties={propertyRows} />
    </div>
  );
}
