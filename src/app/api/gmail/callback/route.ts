import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { exchangeCodeAndSave } from '@/lib/gmail/oauth';

export async function GET(request: NextRequest) {
  const dashboard = new URL('/dashboard/tesoreria/movimientos', request.url);
  const params = request.nextUrl.searchParams;
  const code = params.get('code');
  const state = params.get('state');

  const cookieStore = await cookies();
  const expectedState = cookieStore.get('gmail_state')?.value;
  cookieStore.delete('gmail_state');

  if (params.get('error') || !code || !state || state !== expectedState) {
    dashboard.searchParams.set('gmail', 'error');
    return NextResponse.redirect(dashboard);
  }

  try {
    await exchangeCodeAndSave(code);
    dashboard.searchParams.set('gmail', 'connected');
  } catch (error) {
    console.error('[gmail] Error completando la conexión:', error);
    dashboard.searchParams.set('gmail', 'error');
  }
  return NextResponse.redirect(dashboard);
}
