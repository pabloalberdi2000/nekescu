import postgres from 'postgres';
import { getRatios } from '../src/lib/accounting/ratios.ts';
const sql = postgres(process.env.DATABASE_URL!, { prepare: false, max: 1, connect_timeout: 20 });
try {
  const r = await getRatios(process.env.DEFAULT_COMPANY_ID!, 2026);
  for (const p of r.properties) console.log(p.name, { rent: p.rent, ownExpenses: p.ownExpenses, sharedExpenses: p.sharedExpenses, base: p.base, roi: p.roi });
} finally { await sql.end({ timeout: 5 }); }
