import { NextRequest, NextResponse } from 'next/server';
import { processExpenseEmails } from '@/lib/expenses/process';

export const maxDuration = 300;

export async function GET(request: NextRequest) {
  if (request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const summary = await processExpenseEmails();
    return NextResponse.json(summary);
  } catch (error) {
    console.error('[expenses] Error general:', error);
    return NextResponse.json({ error: 'Error al procesar los correos' }, { status: 500 });
  }
}
