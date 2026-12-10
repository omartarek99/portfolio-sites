import { z } from 'zod';

const bool = z
  .enum(['1', 'true', '0', 'false'])
  .transform((v) => v === '1' || v === 'true');

const Base = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(0).max(65535).default(3000),
  HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** 'false' | 'true' | hop count | comma-separated IPs/CIDRs of the proxy in front of the API */
  TRUST_PROXY: z.string().default('false'),
  /** requests per minute per IP (global); per-route limits are stricter */
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  ADMIN_ORIGIN: z.url().optional(),
  ADMIN_PASSWORD_HASH: z.string().optional(),
  ADMIN_TOTP_SECRET: z.string().optional(),
  MONGO_URL: z.string().optional(),
  MONGO_DB: z.string().default('vizo'),
  SEED_DEMO: bool.default(false),
  /** run the job loop inside the API process (default: only when there is no Mongo to share with a worker) */
  WORKER_INLINE: bool.optional(),
  S3_ENDPOINT: z.url().optional(),
  /** server-side HEAD calls; defaults to S3_ENDPOINT (set to http://minio:9000 inside Docker) */
  S3_INTERNAL_ENDPOINT: z.url().optional(),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().default('vizo'),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().default('Vizo <onboarding@resend.dev>'),
  ADMIN_EMAIL: z.string().optional(),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHAT_ID: z.string().optional(),
  /** base64-encoded Firebase service-account JSON; absent => push is log-only */
  FCM_SERVICE_ACCOUNT_JSON: z.string().optional(),
});

const Full = Base.extend({ JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters') });

export type BaseEnv = z.infer<typeof Base>;
export type Env = z.infer<typeof Full>;

/** `FOO=` in a .env file means "unset". */
const clean = (src: NodeJS.ProcessEnv) => Object.fromEntries(Object.entries(src).filter(([, v]) => v !== undefined && v !== ''));

function run<T>(schema: z.ZodType<T>, src: NodeJS.ProcessEnv): T {
  const r = schema.safeParse(clean(src));
  if (!r.success) {
    // names + rules only - never the offending values (they may be secrets)
    throw new Error('Invalid environment: ' + r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  }
  return r.data;
}

/** Server: JWT_SECRET (>= 32 chars) is mandatory and enforced at boot. */
export const loadEnv = (src: NodeJS.ProcessEnv = process.env): Env => run(Full, src);
/** CLI / worker: no JWT needed. */
export const loadBaseEnv = (src: NodeJS.ProcessEnv = process.env): BaseEnv => run(Base, src);

export function trustProxy(v: string): boolean | string[] | ((addr: string, hop: number) => boolean) {
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (/^\d+$/.test(v)) return (_addr, hop) => hop < Number(v); // trust the first N proxy hops
  return v.split(',').map((s) => s.trim()).filter(Boolean);
}
