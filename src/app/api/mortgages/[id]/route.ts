import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { mortgages } from '@/lib/db/schema';
import { createMortgageFileUrl, deleteMortgageFile } from '@/lib/storage/mortgages';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const [mortgage] = await db.select().from(mortgages).where(eq(mortgages.id, id));
    if (!mortgage?.storagePath) return NextResponse.json({ error: 'La hipoteca no tiene fichero' }, { status: 404 });
    return NextResponse.redirect(await createMortgageFileUrl(mortgage.storagePath));
  } catch (error) {
    console.error('Error reading mortgage file:', error);
    return NextResponse.json({ error: 'Error al abrir el fichero' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const [mortgage] = await db.select().from(mortgages).where(eq(mortgages.id, id));
    if (!mortgage) return NextResponse.json({ error: 'Hipoteca no encontrada' }, { status: 404 });
    await db.delete(mortgages).where(eq(mortgages.id, id));
    if (mortgage.storagePath) {
      try {
        await deleteMortgageFile(mortgage.storagePath);
      } catch (error) {
        console.error('Hipoteca borrada, pero no se pudo borrar el fichero:', error);
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error deleting mortgage:', error);
    return NextResponse.json({ error: 'Error al borrar la hipoteca' }, { status: 500 });
  }
}
