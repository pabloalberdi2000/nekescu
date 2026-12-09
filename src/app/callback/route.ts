import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createBankSession } from '@/lib/enable-banking/client';
import { saveSessionAccounts, syncAllBalances } from '@/lib/bank/accounts';

const BANK_NAME = 'Bankinter';

export async function GET(request: NextRequest) {
  const cuentasUrl = new URL('/dashboard/tesoreria/cuentas', request.url);
  const params = request.nextUrl.searchParams;
  const code = params.get('code');
  const state = params.get('state');

  const cookieStore = await cookies();
  const expectedState = cookieStore.get('eb_state')?.value;
  cookieStore.delete('eb_state');

  if (params.get('error') || !code || !state || state !== expectedState) {
    cuentasUrl.searchParams.set('error', 'bank');
    return NextResponse.redirect(cuentasUrl);
  }

  try {
    const session = await createBankSession(code);
    await saveSessionAccounts(session, process.env.DEFAULT_COMPANY_ID!, BANK_NAME);
    await syncAllBalances();
    return NextResponse.redirect(cuentasUrl);
  } catch (error) {
    console.error('[bank] Error completando la conexión:', error);
    cuentasUrl.searchParams.set('error', 'bank');
    return NextResponse.redirect(cuentasUrl);
  }
}
