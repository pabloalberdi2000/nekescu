import { NextResponse } from 'next/server';
import { syncAllBalances } from '@/lib/bank/accounts';

export async function POST() {
  try {
    const results = await syncAllBalances();
    return NextResponse.json({ results });
  } catch (error) {
    console.error('[bank] Error sincronizando saldos:', error);
    return NextResponse.json({ error: 'Error al sincronizar saldos' }, { status: 500 });
  }
}
