import { buildApp } from './app';
import { createStore } from './boot';
import { loadEnv } from './config';
import { consoleLog } from './ctx';
import { startJobs } from './jobs';
import { Notifier, createSender } from './notify';
import { seedDemo } from './seed';
import { createStorage } from './storage';

async function main() {
  const env = loadEnv(); // throws (rules only, never values) when JWT_SECRET < 32 chars etc.
  const log = consoleLog;
  const store = await createStore(env, log);
  if (env.SEED_DEMO && (await seedDemo(store))) log.info({}, 'demo project seeded (code BAKE24)');
  const notifier = new Notifier(store, createSender(env, log), log);
  const { app, ctx } = await buildApp({ env, store, storage: createStorage(env, (m) => log.warn({}, m)), notifier });

  // what is (not) wired up, as booleans only: never a value
  log.info(
    {
      store: env.MONGO_URL ? 'mongo' : 'memory',
      storage: env.S3_ENDPOINT && env.S3_ACCESS_KEY && env.S3_SECRET_KEY ? 's3' : 'fake',
      push: env.FCM_SERVICE_ACCOUNT_JSON ? 'fcm' : 'log-only',
      alerts: [env.RESEND_API_KEY && env.ADMIN_EMAIL && 'email', env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID && 'telegram'].filter(Boolean),
      adminLogin: !!(env.ADMIN_PASSWORD_HASH && env.ADMIN_TOTP_SECRET),
    },
    'configuration',
  );
  if (!(env.ADMIN_PASSWORD_HASH && env.ADMIN_TOTP_SECRET)) log.warn({}, 'ADMIN_PASSWORD_HASH / ADMIN_TOTP_SECRET unset: admin login is disabled');

  // Without Mongo there is no second process to share data with, so the loop runs here; otherwise `worker.ts` owns it.
  const stopJobs = env.WORKER_INLINE ?? !env.MONGO_URL ? startJobs({ store, notifier, log, rt: ctx.rt }) : undefined;

  let closing = false;
  const shutdown = async (signal: string) => {
    if (closing) return;
    closing = true;
    app.log.info({ signal }, 'shutting down');
    const force = setTimeout(() => process.exit(1), 10_000);
    force.unref();
    await stopJobs?.();
    await app.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  await app.listen({ port: env.PORT, host: env.HOST });
}

main().catch((e: Error) => {
  console.error(`fatal: ${e.name}: ${e.message}`);
  process.exit(1);
});
