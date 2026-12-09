import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankAccounts, bankTransactions } from '@/lib/db/schema';
import {
  bankAccountSchema,
  InvalidBankAccountError,
  prepareBankAccount,
} from '@/lib/validations/bank-account';

function dbErrorCode(error: unknown) {
  return (error as { code?: string; cause?: { code?: string } })?.code ?? (error as { cause?: { code?: string } })?.cause?.code;
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const values = prepareBankAccount(bankAccountSchema.parse(await request.json()));

    const [existing] = await db.select().from(bankAccounts).where(eq(bankAccounts.id, id));
    if (!existing) {
      return NextResponse.json({ error: 'Cuenta no encontrada' }, { status: 404 });
    }

    // El saldo lo calculan la sincronización o los movimientos importados; el manual solo se fija sin movimientos
    const [firstMovement] = await db
      .select({ id: bankTransactions.id })
      .from(bankTransactions)
      .where(eq(bankTransactions.accountId, id))
      .limit(1);

    const { balance, ...editable } = values;
    const canSetBalance = !existing.accountUid && !firstMovement;
    const [updated] = await db
      .update(bankAccounts)
      .set({
        ...editable,
        ...(canSetBalance ? { initialBalance: balance, balance } : {}),
        updatedAt: new Date(),
      })
      .where(eq(bankAccounts.id, id))
      .returning();

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 400 });
    }
    if (error instanceof InvalidBankAccountError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (dbErrorCode(error) === '23505') {
      return NextResponse.json({ error: 'Ya existe una cuenta con ese IBAN' }, { status: 409 });
    }
    console.error('Error updating bank account:', error);
    return NextResponse.json({ error: 'Error al actualizar la cuenta' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const [deleted] = await db.delete(bankAccounts).where(eq(bankAccounts.id, id)).returning();
    if (!deleted) {
      return NextResponse.json({ error: 'Cuenta no encontrada' }, { status: 404 });
    }
    return NextResponse.json({ message: 'Cuenta eliminada correctamente' });
  } catch (error) {
    if (dbErrorCode(error) === '23503') {
      return NextResponse.json(
        { error: 'No se puede eliminar: la cuenta tiene movimientos asociados' },
        { status: 409 }
      );
    }
    console.error('Error deleting bank account:', error);
    return NextResponse.json({ error: 'Error al eliminar la cuenta' }, { status: 500 });
  }
}
