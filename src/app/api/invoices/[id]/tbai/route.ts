import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankTransactions, contacts, invoices, reconciliations } from '@/lib/db/schema';
import {
  createAndSendInvoice,
  createB2bContact,
  downloadLegalPdf,
  waitForInvoice,
} from '@/lib/b2brouter/client';
import { uploadInvoicePdf } from '@/lib/storage/invoices';

export const maxDuration = 300;

const todayInMadrid = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const [invoice] = await db.select().from(invoices).where(eq(invoices.id, id));
    if (!invoice || invoice.type !== 'issued') {
      return NextResponse.json({ error: 'Factura emitida no encontrada' }, { status: 404 });
    }
    if (invoice.b2brouterInvoiceId) {
      return NextResponse.json({ error: 'La factura ya se envió a TicketBAI' }, { status: 409 });
    }
    if (!invoice.contactId || !invoice.invoiceNumber || !invoice.series) {
      return NextResponse.json({ error: 'La factura necesita inquilino, serie y número' }, { status: 400 });
    }

    const [contact] = await db.select().from(contacts).where(eq(contacts.id, invoice.contactId));
    if (!contact?.nif) {
      return NextResponse.json({ error: 'El inquilino necesita NIF para enviarlo a TicketBAI' }, { status: 400 });
    }

    let b2bContactId = contact.b2brouterContactId;
    if (!b2bContactId) {
      b2bContactId = await createB2bContact({
        name: contact.name,
        nif: contact.nif,
        address: contact.address,
        email: contact.email,
      });
      await db.update(contacts).set({ b2brouterContactId: b2bContactId }).where(eq(contacts.id, contact.id));
    }

    const [movement] = await db
      .select({ date: bankTransactions.transactionDate })
      .from(reconciliations)
      .innerJoin(bankTransactions, eq(bankTransactions.id, reconciliations.transactionId))
      .where(eq(reconciliations.invoiceId, id))
      .limit(1);

    const today = todayInMadrid();
    const deliveryDate = (movement?.date ?? invoice.issueDate).toISOString().slice(0, 10);

    const b2bInvoiceId = await createAndSendInvoice({
      number: invoice.invoiceNumber,
      series: invoice.series,
      date: today,
      deliveryDate,
      b2bContactId,
      contactName: contact.name,
      contactNif: contact.nif,
      description: invoice.concept ?? 'Arrendamiento exento artículo 20',
      amount: Number(invoice.total),
    });

    await db
      .update(invoices)
      .set({ b2brouterInvoiceId: b2bInvoiceId, b2brouterState: 'sending', issueDate: new Date(today), updatedAt: new Date() })
      .where(eq(invoices.id, id));

    const status = await waitForInvoice(b2bInvoiceId);
    if (status.state !== 'sent' && status.state !== 'registered') {
      await db.update(invoices).set({ b2brouterState: status.state, updatedAt: new Date() }).where(eq(invoices.id, id));
      return NextResponse.json({ error: `TicketBAI devolvió el estado "${status.state}"` }, { status: 422 });
    }
    if (!status.downloadLegalUrl) {
      return NextResponse.json({ error: 'B2BRouter no devolvió el PDF' }, { status: 502 });
    }

    const pdf = await downloadLegalPdf(status.downloadLegalUrl);
    const pdfPath = await uploadInvoicePdf(invoice.companyId, id, pdf);
    await db
      .update(invoices)
      .set({ pdfPath, b2brouterState: status.state, updatedAt: new Date() })
      .where(eq(invoices.id, id));

    return NextResponse.json({ ok: true, state: status.state, pdfPath });
  } catch (error) {
    console.error('Error sending invoice to TicketBAI:', error);
    const message = error instanceof Error ? error.message : 'Error al enviar a TicketBAI';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
