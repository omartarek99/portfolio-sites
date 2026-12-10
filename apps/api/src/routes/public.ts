import {
  BriefInput,
  BriefReceipt,
  LinkResult,
  PROJECT_CODE_RE,
  UploadRequest,
  makeRefCode,
  normalizeCode,
} from '@vizo/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Ctx } from '../ctx';
import { makeTicket, tell, toProject, verifyFiles, withIdem } from '../domain';
import { DuplicateError, fail } from '../errors';
import { idemKey, requireProject } from '../guards';
import type { BriefRec } from '../store';
import { newId, nowIso, parse, randomInt, randomUUID, safeName } from '../util';

const LinkBody = z.object({ code: z.string().min(1).max(32) });
const FAIL_MAX = 8;
const FAIL_WINDOW = 15 * 60_000;

const briefText = (b: BriefRec) =>
  [
    `Service: ${b.service} | Budget: ${b.budget} | Deadline: ${b.deadline} | Locale: ${b.locale}`,
    b.name ? `Name: ${b.name}` : '',
    b.details ? `Details: ${b.details.slice(0, 500)}` : '',
    `Files: ${b.files.length}`,
  ]
    .filter(Boolean)
    .join('\n');

export function publicRoutes(app: FastifyInstance, ctx: Ctx) {
  app.get('/health', { config: { rateLimit: false } }, async (_req, reply) => {
    try {
      await ctx.store.ping();
      return { ok: true };
    } catch {
      return reply.status(503).send({ ok: false });
    }
  });

  /** Idempotent by `Idempotency-Key`: a retry (offline outbox) returns the original receipt, never a second brief. */
  app.post('/v1/briefs', { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } }, async (req, reply) => {
    const key = idemKey(req);
    const input = parse(BriefInput, req.body);
    const receipt = await withIdem(ctx.store, `brief:${key}`, async () => {
      await verifyFiles(ctx, input.files, 'brief');
      const t = nowIso();
      for (let i = 0; ; i++) {
        const rec: BriefRec = {
          id: newId('brf'),
          refCode: makeRefCode(randomInt),
          service: input.service,
          budget: input.budget,
          deadline: input.deadline,
          name: input.name || undefined,
          details: input.details || undefined,
          files: input.files,
          locale: input.locale,
          status: 'new',
          createdAt: t,
          updatedAt: t,
        };
        try {
          await ctx.store.insertBrief(rec);
          tell(ctx, `New brief ${rec.refCode}`, briefText(rec));
          return BriefReceipt.parse({ refCode: rec.refCode, createdAt: t });
        } catch (e) {
          if (!(e instanceof DuplicateError) || i >= 9) throw e; // refCode clash: draw again
        }
      }
    });
    return reply.status(201).send(receipt);
  });

  /**
   * The PUT url only works for exactly this Content-Type + Content-Length, so the 10 MB cap can't be bypassed.
   * purpose 'project' needs a project token and lands under that project's own prefix.
   */
  app.post('/v1/uploads/presign', { config: { rateLimit: { max: 30, timeWindow: '10 minutes' } } }, async (req) => {
    const body = parse(UploadRequest, req.body);
    const name = safeName(body.name);
    if (body.purpose === 'project') {
      const p = await requireProject(ctx, req);
      return makeTicket(ctx, `projects/${p.id}/${randomUUID()}/${name}`, body);
    }
    return makeTicket(ctx, `briefs/${randomUUID()}/${name}`, body);
  });

  /** Unknown, malformed and deleted codes all give the exact same 404; attempts are limited per IP and per code. */
  app.post('/v1/projects/link', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const { code } = parse(LinkBody, req.body);
    const norm = normalizeCode(code);
    const failKey = `link:fail:${req.ip}`;
    if (ctx.limiter.over(failKey, FAIL_MAX, FAIL_WINDOW)) return fail('rate_limited', 'too many attempts');
    const wellFormed = PROJECT_CODE_RE.test(norm);
    if (wellFormed && !ctx.limiter.hit(`link:code:${norm}`, 10, 10 * 60_000)) return fail('rate_limited', 'too many attempts');

    const p = wellFormed ? await ctx.store.getProjectByCode(norm) : null;
    if (!p || p.deletionRequestedAt) {
      ctx.limiter.hit(failKey, FAIL_MAX, FAIL_WINDOW);
      return fail('not_found', 'not found');
    }
    return LinkResult.parse({ token: await ctx.auth.signClient(p.id, p.tokenVersion), project: await toProject(ctx, p) });
  });
}
