import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { and, eq, ne } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankTransactions, invoices, reconciliations } from '@/lib/db/schema';

const linkSchema = z.object({ invoiceId: z.string().uuid('Factura no válida') });

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const { invoiceId } = linkSchema.parse(await request.json());

    const result = await db.transaction(async (tx) => {
      const [movement] = await tx.select().from(bankTransactions).where(eq(bankTransactions.id, id));
      if (!movement) return { status: 404, body: { error: 'Movimiento no encontrado' } };

      const [invoice] = await tx.select().from(invoices).where(eq(invoices.id, invoiceId));
      if (!invoice) return { status: 404, body: { error: 'Factura no encontrada' } };

      const [existing] = await tx
        .select({ id: reconciliations.id })
        .from(reconciliations)
        .where(eq(reconciliations.transactionId, id));
      if (existing) return { status: 409, body: { error: 'Este movimiento ya tiene una factura vinculada' } };

      await tx.insert(reconciliations).values({ transactionId: id, invoiceId, matchType: 'manual' });
      await tx
        .update(bankTransactions)
        .set({ reconciled: true, reconciledAt: new Date() })
        .where(eq(bankTransactions.id, id));
      await tx
        .update(invoices)
        .set({ status: 'paid', updatedAt: new Date() })
        .where(and(eq(invoices.id, invoiceId), ne(invoices.status, 'cancelled')));

      return { status: 201, body: { ok: true } };
    });

    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 400 });
    }
    console.error('Error linking transaction:', error);
    return NextResponse.json({ error: 'Error al vincular la factura' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    await db.transaction(async (tx) => {
      const linked = await tx
        .select({ invoiceId: reconciliations.invoiceId })
        .from(reconciliations)
        .where(eq(reconciliations.transactionId, id));

      await tx.delete(reconciliations).where(eq(reconciliations.transactionId, id));
      await tx
        .update(bankTransactions)
        .set({ reconciled: false, reconciledAt: null })
        .where(eq(bankTransactions.id, id));

      for (const { invoiceId } of linked) {
        if (!invoiceId) continue;
        const [remaining] = await tx
          .select({ id: reconciliations.id })
          .from(reconciliations)
          .where(eq(reconciliations.invoiceId, invoiceId))
          .limit(1);
        if (!remaining) {
          await tx
            .update(invoices)
            .set({ status: 'pending', updatedAt: new Date() })
            .where(and(eq(invoices.id, invoiceId), eq(invoices.status, 'paid')));
        }
      }
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error unlinking transaction:', error);
    return NextResponse.json({ error: 'Error al desvincular la factura' }, { status: 500 });
  }
}
