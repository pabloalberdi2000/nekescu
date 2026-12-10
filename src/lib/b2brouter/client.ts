const BASE_URL = process.env.B2BROUTER_BASE_URL ?? 'https://api.b2brouter.net';
const ACCOUNT_ID = process.env.B2BROUTER_ACCOUNT_ID!;
const TIN_SCHEME_NIF = '9920';

async function b2bFetch(path: string, init: RequestInit = {}) {
  return fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      'X-B2B-API-Key': process.env.B2BROUTER_API_KEY!,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
    cache: 'no-store',
  });
}

async function b2bJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await b2bFetch(path, init);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = body.errors?.[0]?.message ?? body.error?.message ?? `HTTP ${response.status}`;
    throw new Error(`B2BRouter ${path}: ${message}`);
  }
  return body as T;
}

const plainNif = (nif: string) => nif.replace(/^ES/i, '').trim();

export interface ContactData {
  name: string;
  nif: string;
  address: string | null;
  postalCode: string | null;
  city: string | null;
  email: string | null;
}

export async function createB2bContact(contact: ContactData): Promise<number> {
  const body = await b2bJson<{ contact: { id: number } }>(`/accounts/${ACCOUNT_ID}/contacts`, {
    method: 'POST',
    body: JSON.stringify({
      contact: {
        name: contact.name,
        tin_value: plainNif(contact.nif),
        tin_scheme: TIN_SCHEME_NIF,
        country: 'es',
        language: 'es',
        address: contact.address ?? undefined,
        postalcode: contact.postalCode ?? undefined,
        city: contact.city ?? undefined,
        email: contact.email ?? undefined,
        is_client: true,
        is_provider: false,
      },
    }),
  });
  return body.contact.id;
}

export interface InvoiceData {
  number: string;
  series: string;
  date: string;
  deliveryDate: string;
  b2bContactId: number;
  contactName: string;
  contactNif: string;
  description: string;
  amount: number;
}

export async function createAndSendInvoice(data: InvoiceData): Promise<number> {
  const body = await b2bJson<{ invoice: { id: number } }>(`/accounts/${ACCOUNT_ID}/invoices`, {
    method: 'POST',
    body: JSON.stringify({
      send_after_import: true,
      invoice: {
        type: 'IssuedInvoice',
        number: data.number,
        series_code: data.series,
        date: data.date,
        delivery_date: data.deliveryDate,
        currency: 'EUR',
        contact_id: data.b2bContactId,
        contact: { name: data.contactName, tin_value: plainNif(data.contactNif), country: 'es' },
        invoice_lines_attributes: [
          {
            quantity: 1,
            price: data.amount,
            description: data.description,
            unit: 1,
            taxes_attributes: [{ name: 'IVA', percent: 0, category: 'E', exempt: true, exemption_code: 'E1' }],
          },
        ],
      },
    }),
  });
  return body.invoice.id;
}

export interface InvoiceStatus {
  id: number;
  state: string;
  downloadLegalUrl: string | null;
}

export async function getInvoiceStatus(id: number): Promise<InvoiceStatus> {
  const body = await b2bJson<{ invoice: { id: number; state: string; download_legal_url: string | null } }>(
    `/invoices/${id}`
  );
  return { id: body.invoice.id, state: body.invoice.state, downloadLegalUrl: body.invoice.download_legal_url };
}

export async function waitForInvoice(id: number, timeoutMs = 120_000): Promise<InvoiceStatus> {
  const deadline = Date.now() + timeoutMs;
  let status = await getInvoiceStatus(id);
  while (status.state === 'new' || status.state === 'sending' || status.state === 'processing') {
    if (Date.now() > deadline) throw new Error('B2BRouter sigue procesando la factura');
    await new Promise((resolve) => setTimeout(resolve, 5_000));
    status = await getInvoiceStatus(id);
  }
  return status;
}

export async function downloadLegalPdf(url: string): Promise<Buffer> {
  const response = await b2bFetch(url);
  if (!response.ok) throw new Error(`No se pudo descargar el PDF de B2BRouter (HTTP ${response.status})`);
  return Buffer.from(await response.arrayBuffer());
}
