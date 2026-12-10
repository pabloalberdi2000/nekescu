import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { documents } from '@/lib/db/schema';
import { createDocumentPdfUrl, uploadDocumentPdf } from '@/lib/storage/documents';

const MAX_PDF_BYTES = 10 * 1024 * 1024;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const form = await request.formData();
    const file = form.get('file');

    if (!(file instanceof File) || file.type !== 'application/pdf') {
      return NextResponse.json({ error: 'Sube un fichero PDF' }, { status: 400 });
    }
    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json({ error: 'El PDF supera los 10 MB' }, { status: 400 });
    }

    const [document] = await db.select().from(documents).where(eq(documents.id, id));
    if (!document) {
      return NextResponse.json({ error: 'Documento no encontrado' }, { status: 404 });
    }

    const pdfPath = await uploadDocumentPdf(document.companyId, id, Buffer.from(await file.arrayBuffer()));
    await db.update(documents).set({ pdfPath, updatedAt: new Date() }).where(eq(documents.id, id));

    return NextResponse.json({ pdfPath });
  } catch (error) {
    console.error('Error uploading document PDF:', error);
    return NextResponse.json({ error: 'Error al subir el PDF' }, { status: 500 });
  }
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const [document] = await db.select().from(documents).where(eq(documents.id, id));
    if (!document?.pdfPath) {
      return NextResponse.json({ error: 'El documento no tiene PDF' }, { status: 404 });
    }
    return NextResponse.redirect(await createDocumentPdfUrl(document.pdfPath));
  } catch (error) {
    console.error('Error reading document PDF:', error);
    return NextResponse.json({ error: 'Error al abrir el PDF' }, { status: 500 });
  }
}
