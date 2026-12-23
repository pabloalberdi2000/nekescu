import { and, eq, gte, inArray, isNull, lte, ne } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  bankTransactions,
  companies,
  contacts,
  invoices,
  processedEmails,
  reconciliations,
} from '@/lib/db/schema';
import { extractIssuedInvoice, issuedDate, ExtractedInvoice, ExtractedIssuedInvoice } from '@/lib/ai/extract-invoice';
import { detectDirection } from '@/lib/expenses/invoice-direction';
import { downloadAttachment, getPdfAttachments, listCandidateMessageIds } from '@/lib/gmail/expenses';
import { uploadInvoicePdf } from '@/lib/storage/invoices';

const DAY_MS = 24 * 60 * 60 * 1000;
const MATCH_WINDOW_DAYS = 30;

export interface ExpenseSummary {
  messagesChecked: number;
  imported: number;
  skipped: number;
  linked: number;
  errors: number;
}

const money = (value: number) => value.toFixed(2);

async function findOrCreateSupplier(companyId: string, data: ExtractedInvoice) {
  const nif = data.issuerNif?.replace(/[\s-]+/g, '').toUpperCase() || null;
  const name = data.issuerName?.trim() || nif || 'Proveedor sin nombre';

  if (nif) {
    const [existing] = await db
      .select()
      .from(contacts)
      .where(and(eq(contacts.companyId, companyId), eq(contacts.nif, nif)));
    if (existing) return existing.id;
  }

  const [created] = await db
    .insert(contacts)
    .values({ companyId, type: 'supplier', name, nif })
    .returning();
  return created.id;
}

async function createReceivedInvoice(companyId: string, data: ExtractedInvoice, pdf: Buffer) {
  const contactId = await findOrCreateSupplier(companyId, data);

  const total = data.total!;
  const vatAmount = data.vatAmount ?? 0;
  const subtotal = data.subtotal ?? total - vatAmount;

  const [invoice] = await db
    .insert(invoices)
    .values({
      companyId,
      type: 'received',
      status: 'pending',
      contactId,
      invoiceNumber: data.invoiceNumber,
      series: data.series,
      issueDate: new Date(data.issueDate!),
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      subtotal: money(subtotal),
      taxBase: money(subtotal),
      vatRate: money(data.vatRate ?? 0),
      vatAmount: money(vatAmount),
      irpfAmount: money(data.irpfAmount ?? 0),
      total: money(total),
      concept: data.concept,
    })
    .returning();

  const pdfPath = await uploadInvoicePdf(companyId, invoice.id, pdf);
  await db.update(invoices).set({ pdfPath }).where(eq(invoices.id, invoice.id));

  return { invoiceId: invoice.id, duplicate: false };
}

export async function linkToMovement(invoiceId: string, total: number, issueDate: Date, direction: 'issued' | 'received' = 'received') {
  const movementType = direction === 'issued' ? 'credit' : 'debit';
  const issue = issueDate.getTime();
  const from = new Date(issue - MATCH_WINDOW_DAYS * DAY_MS);
  const to = new Date(issue + MATCH_WINDOW_DAYS * DAY_MS);

  const candidates = await db
    .select({ id: bankTransactions.id, date: bankTransactions.transactionDate })
    .from(bankTransactions)
    .leftJoin(reconciliations, eq(reconciliations.transactionId, bankTransactions.id))
    .where(
      and(
        eq(bankTransactions.type, movementType),
        eq(bankTransactions.amount, money(total)),
        gte(bankTransactions.transactionDate, from),
        lte(bankTransactions.transactionDate, to),
        isNull(reconciliations.id)
      )
    );

  if (candidates.length === 0) return false;

  const distance = (date: Date) => Math.abs(date.getTime() - issue);
  const closest = Math.min(...candidates.map((candidate) => distance(candidate.date)));
  const nearest = candidates.filter((candidate) => distance(candidate.date) === closest);
  if (nearest.length !== 1) return false;

  const transactionId = nearest[0].id;
  await db.insert(reconciliations).values({ transactionId, invoiceId, matchType: 'auto' });
  await db
    .update(invoices)
    .set({ status: 'paid', updatedAt: new Date() })
    .where(and(eq(invoices.id, invoiceId), ne(invoices.status, 'cancelled')));
  await db
    .update(bankTransactions)
    .set({ reconciled: true, reconciledAt: new Date() })
    .where(eq(bankTransactions.id, transactionId));
  return true;
}

// Compara la factura guardada con los datos extraídos del PDF.
// Campos: total, fecha de emisión, número, emisor (recibidas) o receptor (emitidas), y que tenga PDF guardado.
export async function checkSavedInvoice(invoiceId: string, data: ExtractedInvoice | ExtractedIssuedInvoice) {
  const [row] = await db
    .select({
      total: invoices.total,
      issueDate: invoices.issueDate,
      invoiceNumber: invoices.invoiceNumber,
      pdfPath: invoices.pdfPath,
      contactNif: contacts.nif,
      type: invoices.type,
    })
    .from(invoices)
    .leftJoin(contacts, eq(contacts.id, invoices.contactId))
    .where(eq(invoices.id, invoiceId));

  const differences: string[] = [];
  if (!row) return { ok: false, differences: ['factura no encontrada'] };

  if (Number(row.total).toFixed(2) !== Number(data.total).toFixed(2)) {
    differences.push(`total ${row.total} vs PDF ${data.total}`);
  }
  const pdfDate = row.type === 'issued' ? issuedDate(data as ExtractedIssuedInvoice) : data.issueDate;
  if (pdfDate && row.issueDate.toISOString().slice(0, 10) !== pdfDate) {
    differences.push(`fecha ${row.issueDate.toISOString().slice(0, 10)} vs PDF ${pdfDate}`);
  }
  if (row.invoiceNumber !== data.invoiceNumber) {
    differences.push(`número ${row.invoiceNumber} vs PDF ${data.invoiceNumber}`);
  }

  const counterpartNif = (row.type === 'issued' ? (data as ExtractedIssuedInvoice).receiverNif : data.issuerNif)
    ?.replace(/[\s-]+/g, '')
    .toUpperCase();
  if (counterpartNif && row.contactNif && row.contactNif.replace(/[\s-]+/g, '').toUpperCase() !== counterpartNif) {
    differences.push(`contacto ${row.contactNif} vs PDF ${counterpartNif}`);
  }
  if (!row.pdfPath) differences.push('sin PDF guardado');

  return { ok: differences.length === 0, differences };
}

// Validación única del cron: una factura ya guardada (mismo tipo, número y serie si la trae)
// nunca se vuelve a crear ni se vincula de nuevo. Se llama antes de crear cualquier factura.
export async function findSavedInvoice(
  companyId: string,
  type: 'issued' | 'received',
  invoiceNumber: string,
  series: string | null | undefined
) {
  const [row] = await db
    .select({ id: invoices.id })
    .from(invoices)
    .where(
      and(
        eq(invoices.companyId, companyId),
        eq(invoices.type, type),
        eq(invoices.invoiceNumber, invoiceNumber),
        ...(series ? [eq(invoices.series, series)] : [])
      )
    );
  return row ?? null;
}

export async function createIssuedInvoice(companyId: string, data: ExtractedIssuedInvoice, pdf: Buffer) {
  const nif = data.receiverNif?.replace(/[\s-]+/g, '').toUpperCase() || null;
  const [tenant] = nif
    ? await db
        .select({ id: contacts.id, propertyId: contacts.propertyId })
        .from(contacts)
        .where(and(eq(contacts.companyId, companyId), eq(contacts.nif, nif)))
    : [];



  const total = data.total!;
  const vatAmount = data.vatAmount ?? 0;
  const subtotal = data.subtotal ?? total - vatAmount;

  const [invoice] = await db
    .insert(invoices)
    .values({
      companyId,
      type: 'issued',
      status: 'pending',
      contactId: tenant?.id ?? null,
      propertyId: tenant?.propertyId ?? null,
      invoiceNumber: data.invoiceNumber,
      series: data.series,
      issueDate: new Date(issuedDate(data)!),
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      subtotal: money(subtotal),
      taxBase: money(subtotal),
      vatRate: money(data.vatRate ?? 0),
      vatAmount: money(vatAmount),
      irpfAmount: money(data.irpfAmount ?? 0),
      total: money(total),
      concept: data.concept,
    })
    .returning();

  const pdfPath = await uploadInvoicePdf(companyId, invoice.id, pdf);
  await db.update(invoices).set({ pdfPath }).where(eq(invoices.id, invoice.id));

  return { invoiceId: invoice.id, duplicate: false };
}

export async function processExpenseEmails(days = 3): Promise<ExpenseSummary> {
  const companyId = process.env.DEFAULT_COMPANY_ID!;
  const [company] = await db.select().from(companies).where(eq(companies.id, companyId));
  const ourNif = company?.nif ?? '';

  const candidateIds = await listCandidateMessageIds(days);
  const alreadyProcessed = candidateIds.length
    ? await db
        .select({ messageId: processedEmails.messageId })
        .from(processedEmails)
        .where(inArray(processedEmails.messageId, candidateIds))
    : [];
  const done = new Set(alreadyProcessed.map((row) => row.messageId));
  const pending = candidateIds.filter((id) => !done.has(id));

  const summary: ExpenseSummary = { messagesChecked: pending.length, imported: 0, skipped: 0, linked: 0, errors: 0 };

  for (const messageId of pending) {
    try {
      let invoiceId: string | null = null;
      const createdIds: string[] = [];
      let note: string | null = null;

      for (const attachment of await getPdfAttachments(messageId)) {
        const pdf = await downloadAttachment(messageId, attachment.attachmentId);
        const data = await extractIssuedInvoice(pdf, ourNif);

        // Fecha de emisión: en emitidas es la fecha de operación si el PDF la trae.
        const operation = issuedDate(data);

        if (!data.isInvoice || !data.invoiceNumber || !operation || data.total === null) {
          note = 'PDF sin datos de factura';
          continue;
        }

        const direction = detectDirection(ourNif, data.issuerNif, data.receiverNif);
        if (direction === 'unknown') {
          note = 'no se reconoce nuestro NIF como emisor ni receptor';
          continue;
        }

        // Validación única antes de crear: si la factura ya está guardada, no se crea ni se vincula,
        // pero se comprueba que los datos guardados coinciden con el PDF.
        const saved = await findSavedInvoice(companyId, direction, data.invoiceNumber!, data.series);
        if (saved) {
          const check = await checkSavedInvoice(saved.id, data);
          if (check.ok) {
            console.log(`[expenses] 200 factura=${direction} numero=${data.invoiceNumber} ya guardada, datos OK correo=${messageId}`);
          } else {
            console.log(`[expenses] 409 factura=${direction} numero=${data.invoiceNumber} ya guardada, datos distintos: ${check.differences.join('; ')} correo=${messageId}`);
          }
          note = check.ok ? 'factura ya existente, datos OK' : `factura ya existente, revisar: ${check.differences.join('; ')}`;
          continue;
        }

        const result =
          direction === 'issued'
            ? await createIssuedInvoice(companyId, data, pdf)
            : await createReceivedInvoice(companyId, data, pdf);
        if (result.duplicate) {
          note = 'factura ya existente';
          continue;
        }

        // Un correo puede traer varias facturas: se guardan todas, no sólo la última.
        invoiceId ??= result.invoiceId;
        createdIds.push(result.invoiceId!);
        summary.imported++;
        const linked = await linkToMovement(
          result.invoiceId!,
          data.total!,
          new Date(direction === 'issued' ? operation! : data.issueDate!),
          direction
        );
        if (linked) summary.linked++;

        // Un log 200 por cada factura creada: un correo con 4 facturas deja 4 líneas.
        console.log(
          `[expenses] 200 factura=${direction === 'issued' ? 'emitida' : 'recibida'} numero=${data.invoiceNumber} total=${data.total} correo=${messageId} vinculada=${linked ? 'si' : 'no'}`
        );
      }

      await db.insert(processedEmails).values({
        messageId,
        status: createdIds.length ? 'imported' : 'skipped',
        invoiceId,
        note: createdIds.length > 1 ? `facturas creadas: ${createdIds.join(', ')}` : createdIds.length ? null : note ?? 'sin PDF de factura',
      });
      if (!createdIds.length) summary.skipped++;

      if (!createdIds.length) {
        console.log(`[expenses] sin factura nueva correo=${messageId} nota=${note ?? 'sin PDF de factura'}`);
      }
    } catch (error) {
      summary.errors++;
      console.error(`[expenses] 500 correo=${messageId} error=${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const unlinked = await db
    .select({ id: invoices.id, total: invoices.total, issueDate: invoices.issueDate })
    .from(invoices)
    .leftJoin(reconciliations, eq(reconciliations.invoiceId, invoices.id))
    .where(and(eq(invoices.companyId, companyId), eq(invoices.type, 'received'), isNull(reconciliations.id)));

  for (const invoice of unlinked) {
    if (await linkToMovement(invoice.id, Number(invoice.total), invoice.issueDate)) summary.linked++;
  }

  return summary;
}
