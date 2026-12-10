import type { FastifyRequest } from 'fastify';
import type { Ctx } from './ctx';
import { fail } from './errors';
import type { ProjectRec } from './store';

declare module 'fastify' {
  interface FastifyRequest {
    /** set by the project-route auth hook: the project the TOKEN names */
    project?: ProjectRec;
  }
}

const BEARER = /^Bearer ([A-Za-z0-9_-]{10,2000}\.[A-Za-z0-9_-]{10,2000}\.[A-Za-z0-9_-]{10,2000})$/;

export const bearer = (req: FastifyRequest): string | null => BEARER.exec(req.headers.authorization ?? '')?.[1] ?? null;

/**
 * Valid project token + the project still exists, is not pending deletion and the token has not been revoked.
 * Returns the project the TOKEN names; callers must scope every query with `project.id`, never with a URL/body id.
 */
export async function requireProject(ctx: Ctx, req: FastifyRequest): Promise<ProjectRec> {
  const token = bearer(req);
  const claims = token ? await ctx.auth.verifyClient(token) : null;
  if (!claims) return fail('unauthorized');
  const p = await ctx.store.getProject(claims.projectId);
  if (!p || p.tokenVersion !== claims.tv || p.deletionRequestedAt) return fail('unauthorized');
  return p;
}

export async function requireAdmin(ctx: Ctx, req: FastifyRequest): Promise<void> {
  const token = bearer(req);
  if (!token || !(await ctx.auth.verifyAdmin(token))) fail('unauthorized');
}

/** Required header on every non-naturally-idempotent create. */
export function idemKey(req: FastifyRequest): string {
  const k = req.headers['idempotency-key'];
  return typeof k === 'string' && /^[A-Za-z0-9_.:-]{8,128}$/.test(k) ? k : fail('invalid', 'Idempotency-Key header required');
}
