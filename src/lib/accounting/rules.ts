import { and, asc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { accountingRules } from '@/lib/db/schema';

export interface Rule {
  name: string;
  pattern: string;
  direction: string;
  amountMin: number | null;
  amountMax: number | null;
  accountCode: string;
  accountName: string;
}

export async function loadRules(companyId: string): Promise<Rule[]> {
  const rows = await db
    .select()
    .from(accountingRules)
    .where(and(eq(accountingRules.companyId, companyId), eq(accountingRules.active, true)))
    .orderBy(asc(accountingRules.priority), asc(accountingRules.name));
  return rows.map((row) => ({
    name: row.name,
    pattern: row.pattern,
    direction: row.direction,
    amountMin: row.amountMin === null ? null : Number(row.amountMin),
    amountMax: row.amountMax === null ? null : Number(row.amountMax),
    accountCode: row.accountCode,
    accountName: row.accountName,
  }));
}

export function matchRule(rules: Rule[], movement: { description: string | null; type: string; amount: string }) {
  const text = (movement.description ?? '').toLowerCase();
  const amount = Number(movement.amount);
  return (
    rules.find((rule) => {
      if (!text.includes(rule.pattern.toLowerCase())) return false;
      if (rule.direction !== 'any' && rule.direction !== movement.type) return false;
      if (rule.amountMin !== null && amount < rule.amountMin - 0.001) return false;
      if (rule.amountMax !== null && amount > rule.amountMax + 0.001) return false;
      return true;
    }) ?? null
  );
}
