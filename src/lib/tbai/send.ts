import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { bankTransactions, contacts, invoices, properties, reconciliations } from '@/lib/db/schema';
import { createAndSendInvoice, createB2bContact, downloadLegalPdf, waitForInvoice } from '@/lib/b2brouter/client';
import { uploadInvoicePdf } from '@/lib/storage/invoices';

export class TbaiError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export interface SendTbaiInput {
  movementId: string;
  contactId: string;
  propertyId: string;
  series: string;
  number: string;
  concept: string;
}

const todayInMadrid = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());

export async function sendMovementToTbai(input: SendTbaiInput) {
  const companyId = process.env.DEFAULT_COMPANY_ID!;

  const [movement] = await db.select().from(bankTransactions).where(eq(bankTransactions.id, input.movementId));
  if (!movement) throw new TbaiError('Movimiento no encontrado', 404);
  if (movement.type !== 'credit') throw new TbaiError('Solo se pueden enviar ingresos a TicketBAI');

  const [linked] = await db
    .select({ id: reconciliations.id })
    .from(reconciliations)
    .where(eq(reconciliations.transactionId, movement.id))
    .limit(1);
  if (linked) throw new TbaiError('El movimiento ya tiene una factura vinculada');

  const [contact] = await db.select().from(contacts).where(eq(contacts.id, input.contactId));
  if (!contact) throw new TbaiError('Inquilino no encontrado', 404);
  if (!contact.nif) throw new TbaiError('El inquilino necesita NIF para enviarlo a TicketBAI');

  const [property] = await db.select().from(properties).where(eq(properties.id, input.propertyId));
  if (!property) throw new TbaiError('Piso no encontrado', 404);

  const [duplicate] = await db
    .select({ id: invoices.id })
    .from(invoices)
    .where(and(eq(invoices.series, input.series), eq(invoices.invoiceNumber, input.number)))
    .limit(1);
  if (duplicate) throw new TbaiError(`Ya existe una factura ${input.series}-${input.number}`);

  let b2bContactId = contact.b2brouterContactId;
  if (!b2bContactId) {
    b2bContactId = await createB2bContact({
      name: contact.name,
      nif: contact.nif,
      address: contact.address,
      postalCode: contact.postalCode,
      city: contact.city,
      email: contact.email,
    });
    await db.update(contacts).set({ b2brouterContactId: b2bContactId }).where(eq(contacts.id, contact.id));
  }

  const amount = Number(movement.amount);
  const today = todayInMadrid();
  const b2bInvoiceId = await createAndSendInvoice({
    number: input.number,
    series: input.series,
    date: today,
    deliveryDate: movement.transactionDate.toISOString().slice(0, 10),
    b2bContactId,
    contactName: contact.name,
    contactNif: contact.nif,
    description: input.concept,
    amount,
  });

  const status = await waitForInvoice(b2bInvoiceId);
  if (status.state !== 'sent' && status.state !== 'registered') {
    throw new TbaiError(`TicketBAI devolvió el estado "${status.state}" (factura B2BRouter ${b2bInvoiceId})`, 422);
  }
  if (!status.downloadLegalUrl) {
    throw new TbaiError(`B2BRouter no devolvió el PDF (factura B2BRouter ${b2bInvoiceId})`, 502);
  }

  const pdf = await downloadLegalPdf(status.downloadLegalUrl);
  const amountText = amount.toFixed(2);

  return db.transaction(async (tx) => {
    const [invoice] = await tx
      .insert(invoices)
      .values({
        companyId,
        type: 'issued',
        status: 'paid',
        contactId: contact.id,
        propertyId: property.id,
        series: input.series,
        invoiceNumber: input.number,
        issueDate: new Date(today),
        subtotal: amountText,
        taxBase: amountText,
        vatRate: '0.00',
        vatAmount: '0.00',
        irpfAmount: '0.00',
        total: amountText,
        concept: input.concept,
        b2brouterInvoiceId: b2bInvoiceId,
        b2brouterState: status.state,
      })
      .returning();

    const pdfPath = await uploadInvoicePdf(companyId, invoice.id, pdf);
    await tx.update(invoices).set({ pdfPath, updatedAt: new Date() }).where(eq(invoices.id, invoice.id));
    await tx.insert(reconciliations).values({ transactionId: movement.id, invoiceId: invoice.id, matchType: 'manual' });
    await tx
      .update(bankTransactions)
      .set({ reconciled: true, reconciledAt: new Date() })
      .where(eq(bankTransactions.id, movement.id));

    return { invoiceId: invoice.id, b2bInvoiceId, pdfPath };
  });
}
