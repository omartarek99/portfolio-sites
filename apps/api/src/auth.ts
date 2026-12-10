import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { SignJWT, jwtVerify } from 'jose';
import { verify as verifyTotpCode } from 'otplib';

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, o: { N: number; r: number; p: number; maxmem: number }) => Promise<Buffer>;

const ISS = 'vizo-api';
export const AUD = { client: 'vizo-client', admin: 'vizo-admin' } as const;
export const CLIENT_TTL = '90d';
export const ADMIN_TTL_S = 12 * 3600;

export interface ClientClaims {
  projectId: string;
  /** project.tokenVersion at issue time */
  tv: number;
  exp: number;
}
export interface AdminClaims {
  exp: number;
}

export interface Auth {
  signClient(projectId: string, tv: number): Promise<string>;
  verifyClient(token: string): Promise<ClientClaims | null>;
  signAdmin(): Promise<{ token: string; expiresAt: string }>;
  verifyAdmin(token: string): Promise<AdminClaims | null>;
}

/** HS256 only (algorithm pinned on verify), issuer + audience checked, `exp` required. */
export function createAuth(secret: string): Auth {
  if (secret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
  const key = new TextEncoder().encode(secret);
  const base = (aud: string, claims: Record<string, unknown>) =>
    new SignJWT(claims).setProtectedHeader({ alg: 'HS256' }).setIssuer(ISS).setAudience(aud).setIssuedAt();
  const check = async (token: string, aud: string) => {
    try {
      const { payload } = await jwtVerify(token, key, { issuer: ISS, audience: aud, algorithms: ['HS256'], requiredClaims: ['exp', 'sub'] });
      return payload;
    } catch {
      return null;
    }
  };
  return {
    signClient: (projectId, tv) => base(AUD.client, { role: 'client', tv }).setSubject(projectId).setExpirationTime(CLIENT_TTL).sign(key),
    async verifyClient(token) {
      const p = await check(token, AUD.client);
      if (!p || p.role !== 'client' || typeof p.sub !== 'string' || typeof p.tv !== 'number' || typeof p.exp !== 'number') return null;
      return { projectId: p.sub, tv: p.tv, exp: p.exp };
    },
    async signAdmin() {
      const exp = Math.floor(Date.now() / 1000) + ADMIN_TTL_S;
      const token = await base(AUD.admin, { role: 'omar' }).setSubject('omar').setExpirationTime(exp).sign(key);
      return { token, expiresAt: new Date(exp * 1000).toISOString() };
    },
    async verifyAdmin(token) {
      const p = await check(token, AUD.admin);
      return p && p.role === 'omar' && p.sub === 'omar' && typeof p.exp === 'number' ? { exp: p.exp } : null;
    },
  };
}

/* ─────────────── admin password (scrypt) + TOTP ─────────────── */

const N = 2 ** 15;
const R = 8;
const P = 1;
const KEYLEN = 32;
const maxmem = 128 * N * R * 2;

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const h = await scrypt(pw, salt, KEYLEN, { N, r: R, p: P, maxmem });
  return ['scrypt', N, R, P, salt.toString('base64url'), h.toString('base64url')].join(':'); // ':' not '$': safe in .env / docker-compose / shell
}

const DUMMY = { salt: Buffer.alloc(16), hash: Buffer.alloc(KEYLEN) };

/** Constant-time; unparseable stored hashes still burn a scrypt so timing doesn't reveal config problems. */
export async function verifyPassword(pw: string, stored: string | undefined): Promise<boolean> {
  const [alg, n, r, p, salt, hash] = (stored ?? '').split(':');
  const ok = alg === 'scrypt' && n === String(N) && r === String(R) && p === String(P) && !!salt && !!hash;
  const s = ok ? Buffer.from(salt, 'base64url') : DUMMY.salt;
  const want = ok ? Buffer.from(hash, 'base64url') : DUMMY.hash;
  const got = await scrypt(pw, s, want.length || KEYLEN, { N, r: R, p: P, maxmem });
  return ok && want.length === got.length && timingSafeEqual(got, want);
}

/** ±1 step window, and a code can be used once per `used` map (replay protection). `burn=false` checks without consuming (wrong password). */
export async function verifyTotp(secret: string | undefined, code: string, used: Map<string, number>, burn = true): Promise<boolean> {
  if (!secret || !/^\d{6}$/.test(code)) return false;
  let valid = false;
  try {
    valid = (await verifyTotpCode({ secret, token: code, epochTolerance: 30 })).valid;
  } catch {
    return false; // malformed secret
  }
  if (!valid) return false;
  const now = Date.now();
  for (const [k, t] of used) if (now - t > 120_000) used.delete(k);
  if (used.has(code)) return false;
  if (burn) used.set(code, now);
  return true;
}
