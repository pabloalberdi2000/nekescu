import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { journalEntries, journalLines } from '@/lib/db/schema';

const lineSchema = z.object({
  accountCode: z.string().trim().min(1, 'Código de cuenta obligatorio'),
  accountName: z.string().trim().min(1, 'Nombre de cuenta obligatorio'),
  debit: z.number().min(0),
  credit: z.number().min(0),
});

const entrySchema = z.object({
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha no válida'),
  description: z.string().trim().min(1, 'La descripción es obligatoria'),
  lines: z.array(lineSchema).min(2, 'Un asiento necesita al menos dos líneas'),
});

export async function POST(request: NextRequest) {
  try {
    const body = entrySchema.parse(await request.json());

    const cents = (value: number) => Math.round(value * 100);
    const debit = body.lines.reduce((total, line) => total + cents(line.debit), 0);
    const credit = body.lines.reduce((total, line) => total + cents(line.credit), 0);
    if (debit !== credit) {
      return NextResponse.json({ error: 'El debe y el haber no cuadran' }, { status: 400 });
    }
    if (debit === 0) {
      return NextResponse.json({ error: 'El asiento no puede estar a cero' }, { status: 400 });
    }
    if (body.lines.some((line) => line.debit > 0 && line.credit > 0)) {
      return NextResponse.json({ error: 'Cada línea debe tener debe o haber, no ambos' }, { status: 400 });
    }

    const created = await db.transaction(async (tx) => {
      const [entry] = await tx
        .insert(journalEntries)
        .values({
          companyId: process.env.DEFAULT_COMPANY_ID!,
          entryDate: new Date(body.entryDate),
          description: body.description,
          source: 'manual',
        })
        .returning();
      await tx.insert(journalLines).values(
        body.lines.map((line) => ({
          entryId: entry.id,
          accountCode: line.accountCode,
          accountName: line.accountName,
          debit: line.debit.toFixed(2),
          credit: line.credit.toFixed(2),
        }))
      );
      return entry;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 400 });
    }
    console.error('Error creating journal entry:', error);
    return NextResponse.json({ error: 'Error al crear el asiento' }, { status: 500 });
  }
}
