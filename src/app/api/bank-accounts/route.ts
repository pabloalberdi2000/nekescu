import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { db } from '@/lib/db';
import { bankAccounts } from '@/lib/db/schema';
import {
  bankAccountSchema,
  InvalidBankAccountError,
  prepareBankAccount,
} from '@/lib/validations/bank-account';

export async function POST(request: NextRequest) {
  try {
    const values = prepareBankAccount(bankAccountSchema.parse(await request.json()));

    const [created] = await db
      .insert(bankAccounts)
      .values({ ...values, initialBalance: values.balance, companyId: process.env.DEFAULT_COMPANY_ID! })
      .returning();

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 400 });
    }
    if (error instanceof InvalidBankAccountError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const code = (error as { code?: string; cause?: { code?: string } })?.code ?? (error as { cause?: { code?: string } })?.cause?.code;
    if (code === '23505') {
      return NextResponse.json({ error: 'Ya existe una cuenta con ese IBAN' }, { status: 409 });
    }
    console.error('Error creating bank account:', error);
    return NextResponse.json({ error: 'Error al crear la cuenta' }, { status: 500 });
  }
}
