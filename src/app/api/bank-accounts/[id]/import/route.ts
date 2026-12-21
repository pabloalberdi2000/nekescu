import { refreshAccounting } from '@/lib/accounting/journal';
import { NextRequest, NextResponse } from 'next/server';
import { parseStatement, InvalidStatementError } from '@/lib/bank/parse-statement';
import { AccountNotFoundError, importStatement } from '@/lib/bank/import-statement';

const MAX_FILE_BYTES = 5 * 1024 * 1024;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const form = await request.formData();
    const file = form.get('file');

    if (!(file instanceof File) || !file.name.toLowerCase().endsWith('.xlsx')) {
      return NextResponse.json({ error: 'Sube un fichero .xlsx' }, { status: 400 });
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: 'El fichero supera los 5 MB' }, { status: 400 });
    }

    const rows = await parseStatement(Buffer.from(await file.arrayBuffer()));
    const { insertedIds, ...result } = await importStatement(id, rows);
    const accounting = await refreshAccounting(process.env.DEFAULT_COMPANY_ID!);

    return NextResponse.json({ ...result, accounting });
  } catch (error) {
    if (error instanceof InvalidStatementError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof AccountNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    console.error('Error importing statement:', error);
    return NextResponse.json({ error: 'Error al importar el fichero' }, { status: 500 });
  }
}
