import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { randomUUID } from 'crypto';
import { buildAuthUrl } from '@/lib/gmail/oauth';

export async function GET() {
  const state = randomUUID();
  const cookieStore = await cookies();
  cookieStore.set('gmail_state', state, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 600 });
  return NextResponse.redirect(buildAuthUrl(state));
}
