import { createPrivateKey, createSign, KeyObject } from 'crypto';
import { readFileSync } from 'fs';
import path from 'path';

const API_URL = 'https://api.enablebanking.com';
const BANK_NAME = 'Bankinter';
const BANK_COUNTRY = 'ES';
const CONSENT_DAYS = 90;

let cachedKey: KeyObject | null = null;

function getPrivateKey(): KeyObject {
  if (!cachedKey) {
    const inlineKey = process.env.ENABLE_BANKING_PRIVATE_KEY;
    const pem = inlineKey
      ? inlineKey.replace(/\\n/g, '\n')
      : readFileSync(path.resolve(process.cwd(), process.env.ENABLE_BANKING_PRIVATE_KEY_PATH!));
    cachedKey = createPrivateKey(pem);
  }
  return cachedKey;
}

function base64url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function createJwt(): string {
  const appId = process.env.ENABLE_BANKING_APPLICATION_ID!;
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: appId }));
  const payload = base64url(
    JSON.stringify({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: now, exp: now + 3600 })
  );
  const signingInput = `${header}.${payload}`;
  const signer = createSign('RSA-SHA256');
  signer.update(signingInput);
  const signature = signer.sign(getPrivateKey()).toString('base64url');
  return `${signingInput}.${signature}`;
}

async function request<T>(method: 'GET' | 'POST', route: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API_URL}${route}`, {
    method,
    headers: {
      Authorization: `Bearer ${createJwt()}`,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Enable Banking ${method} ${route} -> ${response.status}: ${detail}`);
  }

  return response.json() as Promise<T>;
}

export interface AuthStartResponse {
  url: string;
  authorization_id: string;
}

export interface SessionAccount {
  uid: string;
  account_id?: { iban?: string };
  name?: string;
  currency?: string;
}

export interface SessionResponse {
  session_id: string;
  accounts: SessionAccount[];
  access?: { valid_until?: string };
}

export interface BalanceEntry {
  balance_type: string;
  balance_amount: { amount: string; currency: string };
}

export function startBankAuthorization(state: string): Promise<AuthStartResponse> {
  const validUntil = new Date(Date.now() + CONSENT_DAYS * 24 * 60 * 60 * 1000).toISOString();
  return request<AuthStartResponse>('POST', '/auth', {
    access: { valid_until: validUntil },
    aspsp: { name: BANK_NAME, country: BANK_COUNTRY },
    state,
    redirect_url: process.env.ENABLE_BANKING_REDIRECT_URL!,
    psu_type: 'personal',
  });
}

export function createBankSession(code: string): Promise<SessionResponse> {
  return request<SessionResponse>('POST', '/sessions', { code });
}

export async function getAccountBalances(accountUid: string): Promise<BalanceEntry[]> {
  const result = await request<{ balances: BalanceEntry[] }>('GET', `/accounts/${accountUid}/balances`);
  return result.balances;
}

const PREFERRED_BALANCE_TYPES = ['ITAV', 'XPCD'];

export function pickBalance(balances: BalanceEntry[]): BalanceEntry | undefined {
  return (
    balances.find((balance) => PREFERRED_BALANCE_TYPES.includes(balance.balance_type)) ?? balances[0]
  );
}
