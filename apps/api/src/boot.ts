import type { BaseEnv } from './config';
import type { Log } from './ctx';
import { MemoryStore } from './memory';
import type { Store } from './store';

/** Mongo when MONGO_URL is set, otherwise the in-memory store (dev / demos). Production requires Mongo. */
export async function createStore(env: BaseEnv, log: Log): Promise<Store> {
  if (env.MONGO_URL) {
    const { MongoStore } = await import('./mongo'); // the driver is only loaded when used
    return MongoStore.connect(env.MONGO_URL, env.MONGO_DB);
  }
  if (env.NODE_ENV === 'production') throw new Error('MONGO_URL is required in production');
  log.warn({}, 'MONGO_URL unset - using the in-memory store; data is lost on restart');
  return new MemoryStore();
}
