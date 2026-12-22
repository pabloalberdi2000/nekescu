import { refreshAccounting } from '@/lib/accounting/journal';
import { NextRequest, NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { processExpenseEmails } from '@/lib/expenses/process';
import { processBankinterAlerts } from '@/lib/bank/bankinter-alerts';

export const maxDuration = 300;

export async function GET(request: NextRequest) {
  if (request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const companyId = process.env.DEFAULT_COMPANY_ID!;
    await db.execute(sql`select 1`);
    const summary = await processExpenseEmails();

    let bankinter: Awaited<ReturnType<typeof processBankinterAlerts>> | { error: string } = [];
    try {
      bankinter = await processBankinterAlerts(companyId);
    } catch (error) {
      console.error('[bankinter] Error procesando avisos:', error);
      bankinter = { error: 'No se pudieron procesar los avisos de Bankinter' };
    }

    await refreshAccounting(companyId);
    console.log(
      `[cron/expenses] 200 resumen revisados=${summary.messagesChecked} importadas=${summary.imported} omitidas=${summary.skipped} vinculadas=${summary.linked} errores=${summary.errors} bankinter=${Array.isArray(bankinter) ? bankinter.length : 'error'}`
    );
    return NextResponse.json({ ...summary, bankinter });
  } catch (error) {
    console.error('[expenses] Error general:', error);
    return NextResponse.json({ error: 'Error al procesar los correos' }, { status: 500 });
  }
}
