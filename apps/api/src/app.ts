import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import type { ErrorBody } from '@vizo/shared';
import Fastify, { type FastifyError, type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { createAlert, type Alert } from './alerts';
import { createAuth } from './auth';
import { trustProxy, type Env } from './config';
import type { Ctx, Log } from './ctx';
import { HttpError } from './errors';
import { Notifier, createSender, type PushSender } from './notify';
import { attachRealtime, type Realtime } from './realtime';
import { adminRoutes } from './routes/admin';
import { projectRoutes } from './routes/project';
import { publicRoutes } from './routes/public';
import type { Storage } from './storage';
import type { Store } from './store';
import { Limiter } from './util';

export interface AppDeps {
  env: Env;
  store: Store;
  storage: Storage;
  /** tests inject fakes; production builds them from env */
  sender?: PushSender;
  alert?: Alert;
  /** share one Notifier with the inline job loop (bundling state lives in it) */
  notifier?: Notifier;
  /** log destination (default stdout); tests capture it to prove secrets are redacted */
  logStream?: { write(line: string): void };
}

/** Wrapped (not Object.assign'ed) because a Fastify instance is thenable: returning it from an async fn would unwrap it. */
export interface Built {
  app: FastifyInstance;
  ctx: Ctx;
}

const status = (e: FastifyError) => (typeof e.statusCode === 'number' && e.statusCode >= 400 && e.statusCode < 600 ? e.statusCode : 500);

/** Maps anything thrown to the shared ErrorBody. Never leaks messages of unexpected errors or stack traces. */
function toBody(err: FastifyError): { status: number; body: ErrorBody } {
  if (err instanceof HttpError) return { status: err.status, body: { error: err.code, ...(err.code === 'server' ? {} : { message: err.message }) } };
  const s = status(err);
  if (s === 429) return { status: s, body: { error: 'rate_limited', message: 'too many requests' } };
  if (s === 413) return { status: s, body: { error: 'too_large', message: 'body too large' } };
  if (s === 404) return { status: s, body: { error: 'not_found' } };
  // fastify's own 4xx (malformed JSON, __proto__ poisoning, wrong content-type, empty body)
  if (s < 500) return { status: s, body: { error: 'invalid', message: 'bad request' } };
  return { status: 500, body: { error: 'server' } };
}

export async function buildApp(deps: AppDeps): Promise<Built> {
  const { env, store, storage } = deps;
  const opts: FastifyServerOptions = {
    logger:
      env.LOG_LEVEL === 'silent'
        ? false
        : { level: env.LOG_LEVEL, redact: ['req.headers.authorization', 'req.headers["idempotency-key"]', 'req.headers.cookie'], stream: deps.logStream },
    trustProxy: trustProxy(env.TRUST_PROXY),
    bodyLimit: 100 * 1024,
    routerOptions: { maxParamLength: 200 },
    // default JSON parser already rejects __proto__ / constructor.prototype keys (secure-json-parse); pinned by a test
  };
  const app = Fastify(opts);
  const log = app.log as unknown as Log;

  await app.register(helmet, { contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } } });
  // the mobile app is not a browser: CORS exists only for the admin panel's origin
  await app.register(cors, { origin: env.ADMIN_ORIGIN ? [env.ADMIN_ORIGIN] : false, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], maxAge: 600 });
  await app.register(rateLimit, { global: true, max: env.RATE_LIMIT_MAX, timeWindow: '1 minute' });

  app.setErrorHandler((err: FastifyError, req, reply) => {
    const { status: code, body } = toBody(err);
    if (code >= 500) {
      // name/code + frames only: messages of unexpected errors may embed connection strings or user input
      const frames = (err.stack ?? '').split('\n').filter((l) => l.startsWith('    at ')).slice(0, 6);
      req.log.error({ err: { name: err.name, code: err.code, frames } }, 'unhandled error');
    }
    return reply.status(code).send(body);
  });
  // the rate-limit plugin skips the 404 handler unless told to: scanners probing random paths are limited too
  app.setNotFoundHandler({ preHandler: app.rateLimit() }, (_req, reply) => reply.status(404).send({ error: 'not_found' } satisfies ErrorBody));

  const auth = createAuth(env.JWT_SECRET);
  const rt: Realtime = attachRealtime(app.server, { auth, store, origin: env.ADMIN_ORIGIN });
  const ctx: Ctx = {
    env,
    log,
    store,
    storage,
    auth,
    rt,
    notifier: deps.notifier ?? new Notifier(store, deps.sender ?? createSender(env, log), log),
    alert: deps.alert ?? createAlert(env, log),
    limiter: new Limiter(),
    totpUsed: new Map(),
  };

  publicRoutes(app, ctx);
  projectRoutes(app, ctx);
  adminRoutes(app, ctx);

  app.addHook('onClose', async () => {
    rt.close();
    await store.close();
  });

  return { app, ctx };
}
