import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { fail } from './errors';

export const newId = (prefix: string) => `${prefix}_${randomBytes(9).toString('base64url')}`;
export { randomInt, randomUUID };

/** Route-param / body id shape. */
export const IdParam = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

/**
 * Strictly increasing ISO timestamps (ms). Messages use `createdAt` as the paging cursor, so two rows must never
 * share one. ponytail: per-process; with several API instances switch the cursor to a ULID.
 */
let last = 0;
export const nowIso = () => new Date((last = Math.max(Date.now(), last + 1))).toISOString();

/** Zod parse that throws our 400 with schema messages only (never echoes input values). */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const r = schema.safeParse(data);
  if (!r.success) {
    const msg = r.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join('.') || 'body'}: ${i.message}`)
      .join('; ');
    return fail('invalid', msg);
  }
  return r.data;
}

/** Storage-key-safe file name (ASCII only; the original name is kept separately for display). */
export const safeName = (n: string) =>
  n
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^[._]+/, '')
    .slice(-100) || 'file';

const SEG = '[A-Za-z0-9_][A-Za-z0-9._-]{0,99}';
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const BRIEF_KEY = new RegExp(`^briefs/${UUID}/${SEG}$`);
const PROJECT_TAIL = new RegExp(`^${UUID}/${SEG}$`);

export const projectPrefix = (projectId: string) => `projects/${projectId}/`;
export const isBriefKey = (key: string) => BRIEF_KEY.test(key);
export const isProjectKey = (projectId: string, key: string) =>
  key.startsWith(projectPrefix(projectId)) && PROJECT_TAIL.test(key.slice(projectPrefix(projectId).length));

/** Sliding-window counters. ponytail: in-process (one API instance, plan §7.3); move to Redis if scaled out. */
export class Limiter {
  private hits = new Map<string, number[]>();

  private live(key: string, windowMs: number, now: number) {
    return (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
  }

  /** Has `key` already used up `max` hits in the window? (does not record) */
  over(key: string, max: number, windowMs: number, now = Date.now()) {
    return this.live(key, windowMs, now).length >= max;
  }

  /** Record a hit; returns false when the budget was already spent. */
  hit(key: string, max: number, windowMs: number, now = Date.now()): boolean {
    const arr = this.live(key, windowMs, now);
    const ok = arr.length < max;
    if (ok) arr.push(now);
    this.hits.set(key, arr);
    if (this.hits.size > 5000) {
      for (const [k, v] of this.hits) if (!v.length || now - v[v.length - 1]! > 3_600_000) this.hits.delete(k);
    }
    return ok;
  }
}

export const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + '…');
