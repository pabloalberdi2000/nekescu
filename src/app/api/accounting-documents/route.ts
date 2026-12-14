import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { db } from '@/lib/db';
import { accountingDocuments } from '@/lib/db/schema';
import { uploadAccountingFile } from '@/lib/storage/accounting';

const MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-excel': 'xls',
  'text/csv': 'csv',
};

export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const file = form.get('file');
    const kind = String(form.get('kind') ?? '');
    const year = Number(form.get('year'));

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Selecciona un fichero' }, { status: 400 });
    }
    const extension = ALLOWED_TYPES[file.type];
    if (!extension) {
      return NextResponse.json({ error: 'Formatos permitidos: PDF, XLSX, XLS o CSV' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'El fichero supera los 20 MB' }, { status: 400 });
    }
    if (kind !== 'balance' && kind !== 'pyg') {
      return NextResponse.json({ error: 'Tipo no válido' }, { status: 400 });
    }
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      return NextResponse.json({ error: 'Ejercicio no válido' }, { status: 400 });
    }

    const companyId = process.env.DEFAULT_COMPANY_ID!;
    const id = randomUUID();
    const storagePath = `${companyId}/${year}/${kind}-${id}.${extension}`;

    await uploadAccountingFile(storagePath, Buffer.from(await file.arrayBuffer()), file.type);

    const [created] = await db
      .insert(accountingDocuments)
      .values({
        id,
        companyId,
        fiscalYear: year,
        kind,
        fileName: file.name,
        storagePath,
        contentType: file.type,
      })
      .returning();

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error('Error uploading accounting document:', error);
    return NextResponse.json({ error: 'Error al subir el documento' }, { status: 500 });
  }
}
