import postgres from 'postgres';
import { createClient } from '@supabase/supabase-js';
import { extractIssuedInvoice, issuedDate } from './src/lib/ai/extract-invoice';
async function main() {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, ssl: 'require', prepare: false });
  const rows = await sql`select id, invoice_number, series, issue_date::text fecha, pdf_path from invoices where type = 'issued' and pdf_path is not null order by invoice_number`;
  const supa = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const out: unknown[] = [];
  for (const r of rows) {
    const { data, error } = await supa.storage.from('invoices').download(r.pdf_path);
    if (error || !data) { out.push({ n: r.invoice_number, error: error?.message }); continue; }
    const pdf = Buffer.from(await data.arrayBuffer());
    try {
      const d = await extractIssuedInvoice(pdf, 'B16397069');
      out.push({ id: r.id, n: r.invoice_number, guardada: r.fecha.slice(0, 10), emision: d.issueDate, operacion: d.operationDate, usada: issuedDate(d), numPdf: d.invoiceNumber, totalPdf: d.total });
    } catch (e) {
      out.push({ n: r.invoice_number, error_ia: (e as Error).message.slice(0, 100) });
    }
  }
  console.log(JSON.stringify(out, null, 1));
  await sql.end();
  process.exit(0);
}
main().catch((e) => { console.log('ERROR', e.message); process.exit(1); });
