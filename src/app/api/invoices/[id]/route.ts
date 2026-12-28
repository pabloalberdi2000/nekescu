import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { bankTransactions, invoices, reconciliations } from '@/lib/db/schema';
import { invoiceSchema } from '@/lib/validations/invoice';
import { eq } from 'drizzle-orm';
import { deleteInvoicePdf } from '@/lib/storage/invoices';
import { refreshAccounting } from '@/lib/accounting/journal';

// GET /api/invoices/[id] - Obtener factura por ID
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const [invoice] = await db
      .select()
      .from(invoices)
      .where(eq(invoices.id, (await params).id));

    if (!invoice) {
      return NextResponse.json(
        { error: 'Factura no encontrada' },
        { status: 404 }
      );
    }

    return NextResponse.json(invoice);
  } catch (error) {
    console.error('Error fetching invoice:', error);
    return NextResponse.json(
      { error: 'Error al obtener factura' },
      { status: 500 }
    );
  }
}

// PUT /api/invoices/[id] - Actualizar factura
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await request.json();

    // Validar datos
    const validatedData = invoiceSchema.parse(body);

    // Actualizar en la base de datos
    const [updatedInvoice] = await db
      .update(invoices)
      .set({ ...validatedData as any, updatedAt: new Date() })
      .where(eq(invoices.id, (await params).id))
      .returning();

    if (!updatedInvoice) {
      return NextResponse.json(
        { error: 'Factura no encontrada' },
        { status: 404 }
      );
    }

    return NextResponse.json(updatedInvoice);
  } catch (error) {
    console.error('Error updating invoice:', error);

    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json(
        { error: 'Datos inválidos', details: error },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: 'Error al actualizar factura' },
      { status: 500 }
    );
  }
}

// DELETE /api/invoices/[id] - Eliminar factura
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const id = (await params).id;

    const deletedInvoice = await db.transaction(async (tx) => {
      const [invoice] = await tx.select().from(invoices).where(eq(invoices.id, id));
      if (!invoice) return null;

      const links = await tx
        .select({ transactionId: reconciliations.transactionId })
        .from(reconciliations)
        .where(eq(reconciliations.invoiceId, id));

      await tx.delete(reconciliations).where(eq(reconciliations.invoiceId, id));

      for (const { transactionId } of links) {
        if (!transactionId) continue;
        const [remaining] = await tx
          .select({ id: reconciliations.id })
          .from(reconciliations)
          .where(eq(reconciliations.transactionId, transactionId))
          .limit(1);
        if (!remaining) {
          await tx
            .update(bankTransactions)
            .set({ reconciled: false, reconciledAt: null })
            .where(eq(bankTransactions.id, transactionId));
        }
      }

      await tx.delete(invoices).where(eq(invoices.id, id));
      return invoice;
    });

    if (!deletedInvoice) {
      return NextResponse.json(
        { error: 'Factura no encontrada' },
        { status: 404 }
      );
    }

    // Descontabiliza: se regenera el diario sin el asiento de la factura y con los cobros que
    // hayan quedado sin vincular (que vuelven a contabilizarse como movimiento sin factura).
    try {
      await refreshAccounting(deletedInvoice.companyId);
    } catch (error) {
      console.error('Factura borrada, pero no se pudo actualizar el diario:', error);
    }

    if (deletedInvoice.pdfPath) {
      try {
        await deleteInvoicePdf(deletedInvoice.pdfPath);
      } catch (error) {
        console.error('Factura borrada, pero no se pudo borrar su PDF del storage:', error);
      }
    }

    return NextResponse.json({ message: 'Factura eliminada correctamente' });
  } catch (error) {
    console.error('Error deleting invoice:', error);
    return NextResponse.json(
      { error: 'Error al eliminar factura' },
      { status: 500 }
    );
  }
}
