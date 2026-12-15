import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { db } from '@/lib/db';
import { mortgages } from '@/lib/db/schema';
import { uploadMortgageFile } from '@/lib/storage/mortgages';

const MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-excel': 'xls',
  'text/csv': 'csv',
};

export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const file = form.get('file');
    const name = String(form.get('name') ?? '').trim();
    const loanNumber = String(form.get('loanNumber') ?? '').trim() || null;
    const propertyId = String(form.get('propertyId') ?? '') || null;
    const accountCode = String(form.get('accountCode') ?? '').trim();
    const accountName = String(form.get('accountName') ?? '').trim();

    if (!name) return NextResponse.json({ error: 'El nombre de la hipoteca es obligatorio' }, { status: 400 });
    if (!accountCode || !accountName) return NextResponse.json({ error: 'Falta la cuenta contable' }, { status: 400 });

    const companyId = process.env.DEFAULT_COMPANY_ID!;
    const id = randomUUID();
    let storagePath: string | null = null;
    let fileName: string | null = null;
    let contentType: string | null = null;

    if (file instanceof File && file.size > 0) {
      const extension = ALLOWED[file.type];
      if (!extension) return NextResponse.json({ error: 'Formatos permitidos: PDF, XLSX, XLS o CSV' }, { status: 400 });
      if (file.size > MAX_BYTES) return NextResponse.json({ error: 'El fichero supera los 20 MB' }, { status: 400 });
      storagePath = `${companyId}/${id}.${extension}`;
      await uploadMortgageFile(storagePath, Buffer.from(await file.arrayBuffer()), file.type);
      fileName = file.name;
      contentType = file.type;
    }

    const [created] = await db
      .insert(mortgages)
      .values({
        id,
        companyId,
        name,
        loanNumber,
        propertyId,
        accountCode,
        accountName,
        fileName,
        storagePath,
        contentType,
      })
      .returning();

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error('Error creating mortgage:', error);
    return NextResponse.json({ error: 'Error al guardar la hipoteca' }, { status: 500 });
  }
}
