import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankTransactions, documents, movementDocuments } from '@/lib/db/schema';

const bodySchema = z.object({ documentId: z.string().uuid('Documento no válido') });

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const { documentId } = bodySchema.parse(await request.json());

    const [movement] = await db.select({ id: bankTransactions.id }).from(bankTransactions).where(eq(bankTransactions.id, id));
    if (!movement) return NextResponse.json({ error: 'Movimiento no encontrado' }, { status: 404 });

    const [document] = await db.select({ id: documents.id }).from(documents).where(eq(documents.id, documentId));
    if (!document) return NextResponse.json({ error: 'Documento no encontrado' }, { status: 404 });

    await db
      .insert(movementDocuments)
      .values({ transactionId: id, documentId })
      .onConflictDoNothing();

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 400 });
    }
    console.error('Error linking document to movement:', error);
    return NextResponse.json({ error: 'Error al vincular el documento' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const documentId = request.nextUrl.searchParams.get('documentId');

  if (!documentId) {
    return NextResponse.json({ error: 'documentId es obligatorio' }, { status: 400 });
  }

  try {
    await db
      .delete(movementDocuments)
      .where(and(eq(movementDocuments.transactionId, id), eq(movementDocuments.documentId, documentId)));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error unlinking document from movement:', error);
    return NextResponse.json({ error: 'Error al desvincular el documento' }, { status: 500 });
  }
}
