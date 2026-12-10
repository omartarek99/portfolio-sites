/** Separate process (same image, `node dist/worker.js`): pushes, notification bundles, quiet-hours deferrals, weekly digest. */
import { createStore } from './boot';
import { loadBaseEnv } from './config';
import { consoleLog } from './ctx';
import { startJobs } from './jobs';
import { Notifier, createSender } from './notify';

async function main() {
  const env = loadBaseEnv();
  if (!env.MONGO_URL) throw new Error('the worker needs MONGO_URL (it shares the database with the API)');
  const log = consoleLog;
  const store = await createStore(env, log);
  const stop = startJobs({ store, notifier: new Notifier(store, createSender(env, log), log), log });
  log.info({}, 'worker started');

  const shutdown = async () => {
    await stop();
    await store.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown());
  process.on('SIGINT', () => void shutdown());
}

main().catch((e: Error) => {
  console.error(`fatal: ${e.name}: ${e.message}`);
  process.exit(1);
});
