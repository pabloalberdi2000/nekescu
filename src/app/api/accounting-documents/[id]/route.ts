import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { accountingDocuments } from '@/lib/db/schema';
import { createAccountingFileUrl, deleteAccountingFile } from '@/lib/storage/accounting';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const [document] = await db.select().from(accountingDocuments).where(eq(accountingDocuments.id, id));
    if (!document) return NextResponse.json({ error: 'Documento no encontrado' }, { status: 404 });
    return NextResponse.redirect(await createAccountingFileUrl(document.storagePath));
  } catch (error) {
    console.error('Error reading accounting document:', error);
    return NextResponse.json({ error: 'Error al abrir el documento' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const [document] = await db.select().from(accountingDocuments).where(eq(accountingDocuments.id, id));
    if (!document) return NextResponse.json({ error: 'Documento no encontrado' }, { status: 404 });

    await db.delete(accountingDocuments).where(eq(accountingDocuments.id, id));
    try {
      await deleteAccountingFile(document.storagePath);
    } catch (error) {
      console.error('Documento borrado, pero no se pudo borrar el fichero:', error);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error deleting accounting document:', error);
    return NextResponse.json({ error: 'Error al borrar el documento' }, { status: 500 });
  }
}
