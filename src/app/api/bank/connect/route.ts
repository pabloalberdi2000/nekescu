import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { randomUUID } from 'crypto';
import { startBankAuthorization } from '@/lib/enable-banking/client';

const CUENTAS_PATH = '/dashboard/tesoreria/cuentas';

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;

  try {
    const state = randomUUID();
    const { url } = await startBankAuthorization(state);

    const cookieStore = await cookies();
    cookieStore.set('eb_state', state, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 600,
    });

    return NextResponse.redirect(url);
  } catch (error) {
    console.error('[bank] Error iniciando la conexión:', error);
    return NextResponse.redirect(`${origin}${CUENTAS_PATH}?error=connect`);
  }
}
