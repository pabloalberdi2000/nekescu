import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { db } from '@/lib/db';
import { documents } from '@/lib/db/schema';
import { documentSchema, toDocumentValues } from '@/lib/validations/document';

export async function POST(request: NextRequest) {
  try {
    const values = toDocumentValues(documentSchema.parse(await request.json()));
    const [created] = await db
      .insert(documents)
      .values({ ...values, companyId: process.env.DEFAULT_COMPANY_ID! })
      .returning();
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 400 });
    }
    console.error('Error creating document:', error);
    return NextResponse.json({ error: 'Error al crear el documento' }, { status: 500 });
  }
}
