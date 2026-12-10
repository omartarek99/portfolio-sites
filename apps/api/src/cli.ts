/** Omar's admin CLI: `pnpm --filter @vizo/api cli <command>` (see `help`). Talks to the database directly. */
import { pathToFileURL } from 'node:url';
import { Writable } from 'node:stream';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { LIMITS, PROJECT_KINDS, type ProjectKind } from '@vizo/shared';
import { generateSecret, generateURI } from 'otplib';
import { hashPassword } from './auth';
import { createStore } from './boot';
import { loadBaseEnv } from './config';
import { consoleLog } from './ctx';
import { createProject } from './domain';
import { seedDemo } from './seed';
import type { Store } from './store';

const HELP = `Commands:
  hash-password                       prompt for the admin password, print ADMIN_PASSWORD_HASH
  totp-secret                         create an ADMIN_TOTP_SECRET + otpauth:// URI for your authenticator app
  create-project --title T --client NAME --kind website|video|presentation [--locale en|ar]
  list-projects
  seed-demo                           create the demo project (code BAKE24) if missing`;

/** Hidden prompt on a TTY (echo goes to a black hole); first line of stdin when piped. */
async function secret(prompt: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdin.isTTY ? new Writable({ write: (_c, _e, cb) => cb() }) : undefined, terminal: !!process.stdin.isTTY });
  if (process.stdin.isTTY) process.stderr.write(prompt);
  const line = await new Promise<string>((resolve) => {
    rl.once('line', resolve);
    rl.once('close', () => resolve(''));
  });
  rl.close();
  if (process.stdin.isTTY) process.stderr.write('\n');
  return line;
}

/** The CLI only makes sense against the real database (an in-memory store would vanish with the process). */
async function db() {
  const env = loadBaseEnv();
  if (!env.MONGO_URL) throw new Error('MONGO_URL is required for this command');
  return createStore(env, consoleLog);
}

/** Everything the commands touch from the outside, so tests can pass a MemoryStore and canned input. */
export interface CliDeps {
  store: () => Promise<Store>;
  secret: (prompt: string) => Promise<string>;
  tty: boolean;
  out: (line: string) => void;
}

export async function run(argv: string[], d: CliDeps) {
  const [cmd, ...rest] = argv;
  switch (cmd) {
    case 'hash-password': {
      const pw = await d.secret('New admin password (min 12 chars): ');
      if (pw.length < 12) throw new Error('password must be at least 12 characters');
      if (d.tty && pw !== (await d.secret('Repeat: '))) throw new Error('passwords differ');
      d.out(`ADMIN_PASSWORD_HASH=${await hashPassword(pw)}`);
      return;
    }
    case 'totp-secret': {
      const s = generateSecret();
      d.out(`ADMIN_TOTP_SECRET=${s}`);
      d.out(generateURI({ issuer: 'Vizo', label: 'omar', secret: s }));
      return;
    }
    case 'create-project': {
      const { values: v } = parseArgs({ args: rest, options: { title: { type: 'string' }, client: { type: 'string' }, kind: { type: 'string' }, locale: { type: 'string', default: 'en' } } });
      if (!v.title?.trim() || !v.client?.trim() || !(PROJECT_KINDS as readonly string[]).includes(v.kind ?? '') || !['en', 'ar'].includes(v.locale ?? '')) {
        throw new Error('usage: create-project --title T --client NAME --kind website|video|presentation [--locale en|ar]');
      }
      const store = await d.store();
      try {
        const p = await createProject(store, {
          title: v.title.trim().slice(0, LIMITS.title),
          clientName: v.client.trim().slice(0, LIMITS.name),
          kind: v.kind as ProjectKind,
          locale: v.locale as 'en' | 'ar',
        });
        d.out(`created ${p.id}\ncode: ${p.code}  (give this to the client; it links the app to the project)`);
      } finally {
        await store.close();
      }
      return;
    }
    case 'list-projects': {
      const store = await d.store();
      try {
        for (const p of await store.listProjects()) {
          const done = p.milestones.filter((m) => m.status === 'done').length;
          d.out([p.code, p.status.padEnd(9), p.kind.padEnd(12), `${done}/${p.milestones.length}`, p.title, p.deletionRequestedAt ? '[DELETION REQUESTED]' : ''].join('  ').trimEnd());
        }
      } finally {
        await store.close();
      }
      return;
    }
    case 'seed-demo': {
      const store = await d.store();
      try {
        d.out((await seedDemo(store)) ? 'demo project created (code BAKE24)' : 'demo project already exists');
      } finally {
        await store.close();
      }
      return;
    }
    case undefined:
    case 'help':
      d.out(HELP);
      return;
    default:
      throw new Error(`unknown command "${cmd.slice(0, 40)}" (try: help)`);
  }
}

// only when executed (not when a test imports `run`)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2), { store: db, secret, tty: !!process.stdin.isTTY, out: console.log }).catch((e: Error) => {
    console.error(`error: ${e.message}`); // our own messages only; env errors list rule names, never values
    process.exit(1);
  });
}
