import type { Alert } from './alerts';
import type { Auth } from './auth';
import type { Env } from './config';
import type { Notifier } from './notify';
import type { Realtime } from './realtime';
import type { Storage } from './storage';
import type { Store } from './store';
import type { Limiter } from './util';

/** The slice of pino we use (Fastify's `app.log` satisfies it; the worker/CLI pass a console shim). */
export interface Log {
  info: (o: object, msg?: string) => void;
  warn: (o: object, msg?: string) => void;
  error: (o: object, msg?: string) => void;
}

export const consoleLog: Log = {
  info: (o, m) => console.log(JSON.stringify({ level: 'info', msg: m, ...o })),
  warn: (o, m) => console.warn(JSON.stringify({ level: 'warn', msg: m, ...o })),
  error: (o, m) => console.error(JSON.stringify({ level: 'error', msg: m, ...o })),
};

/** Everything a route needs. Built once in app.ts; tests inject fakes for storage / push / alerts. */
export interface Ctx {
  env: Env;
  log: Log;
  store: Store;
  storage: Storage;
  auth: Auth;
  rt: Realtime;
  notifier: Notifier;
  alert: Alert;
  limiter: Limiter;
  /** admin TOTP codes already used (code -> ms); a code works once */
  totpUsed: Map<string, number>;
}
