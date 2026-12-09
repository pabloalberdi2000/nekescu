import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { appSettings } from '@/lib/db/schema';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GMAIL_API = 'https://gmail.googleapis.com/gmail/v1/users/me';
const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
const REFRESH_TOKEN_KEY = 'gmail_refresh_token';

let cachedAccess: { token: string; expiresAt: number } | null = null;

export function buildAuthUrl(state: string) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: process.env.GOOGLE_REDIRECT_URI!,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    login_hint: process.env.EMAIL_USER!,
    state,
  });
  return `${AUTH_URL}?${params.toString()}`;
}

async function postToken(body: Record<string, string>) {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      ...body,
    }),
    cache: 'no-store',
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`Google token error: ${data.error_description ?? data.error}`);
  return data as { access_token: string; expires_in: number; refresh_token?: string };
}

export async function exchangeCodeAndSave(code: string) {
  const tokens = await postToken({
    code,
    redirect_uri: process.env.GOOGLE_REDIRECT_URI!,
    grant_type: 'authorization_code',
  });

  if (!tokens.refresh_token) {
    throw new Error('Google no devolvió refresh_token; revoca el acceso de la app y vuelve a conectar');
  }

  await db
    .insert(appSettings)
    .values({ key: REFRESH_TOKEN_KEY, value: tokens.refresh_token })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: tokens.refresh_token, updatedAt: new Date() } });

  cachedAccess = { token: tokens.access_token, expiresAt: Date.now() + tokens.expires_in * 1000 - 60_000 };
}

export async function isGmailConnected() {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, REFRESH_TOKEN_KEY));
  return Boolean(row);
}

async function getAccessToken() {
  if (cachedAccess && cachedAccess.expiresAt > Date.now()) return cachedAccess.token;

  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, REFRESH_TOKEN_KEY));
  if (!row) throw new Error('Gmail no está conectado');

  const tokens = await postToken({ refresh_token: row.value, grant_type: 'refresh_token' });
  cachedAccess = { token: tokens.access_token, expiresAt: Date.now() + tokens.expires_in * 1000 - 60_000 };
  return tokens.access_token;
}

export async function gmailGet<T>(path: string, params?: Record<string, string>): Promise<T> {
  const url = new URL(`${GMAIL_API}${path}`);
  if (params) Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${await getAccessToken()}` },
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Gmail API ${path} -> ${response.status}: ${await response.text()}`);
  return response.json() as Promise<T>;
}
