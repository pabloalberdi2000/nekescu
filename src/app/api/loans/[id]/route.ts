import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { loans } from '@/lib/db/schema';
import { createMortgageFileUrl, deleteMortgageFile } from '@/lib/storage/mortgages';

// GET /api/loans/[id] - Abre el contrato PDF (enlace temporal).
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const [loan] = await db.select().from(loans).where(eq(loans.id, id));
    if (!loan?.storagePath) return NextResponse.json({ error: 'El préstamo no tiene contrato' }, { status: 404 });
    return NextResponse.redirect(await createMortgageFileUrl(loan.storagePath));
  } catch (error) {
    console.error('Error reading loan file:', error);
    return NextResponse.json({ error: 'Error al abrir el contrato' }, { status: 500 });
  }
}

// PATCH /api/loans/[id] - Cambia el nombre del préstamo.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const body = await request.json();
    const name = String(body.name ?? '').trim();
    if (!name) return NextResponse.json({ error: 'El nombre no puede estar vacío' }, { status: 400 });
    const [updated] = await db.update(loans).set({ name }).where(eq(loans.id, id)).returning({ id: loans.id, name: loans.name });
    if (!updated) return NextResponse.json({ error: 'Préstamo no encontrado' }, { status: 404 });
    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error renaming loan:', error);
    return NextResponse.json({ error: 'Error al cambiar el nombre' }, { status: 500 });
  }
}

// DELETE /api/loans/[id] - Borra el préstamo, su cuadro (en cascada) y el PDF.
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const [loan] = await db.select().from(loans).where(eq(loans.id, id));
    if (!loan) return NextResponse.json({ error: 'Préstamo no encontrado' }, { status: 404 });
    await db.delete(loans).where(eq(loans.id, id));
    if (loan.storagePath) {
      try {
        await deleteMortgageFile(loan.storagePath);
      } catch (error) {
        console.error('Préstamo borrado, pero no se pudo borrar el contrato:', error);
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error deleting loan:', error);
    return NextResponse.json({ error: 'Error al borrar el préstamo' }, { status: 500 });
  }
}
