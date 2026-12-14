import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { journalEntries } from '@/lib/db/schema';

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const deleted = await db
      .delete(journalEntries)
      .where(and(eq(journalEntries.id, id), eq(journalEntries.source, 'manual')))
      .returning({ id: journalEntries.id });
    if (deleted.length === 0) {
      return NextResponse.json({ error: 'Solo se pueden borrar asientos manuales' }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error deleting journal entry:', error);
    return NextResponse.json({ error: 'Error al borrar el asiento' }, { status: 500 });
  }
}
