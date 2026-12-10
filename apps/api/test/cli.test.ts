import { PROJECT_CODE_RE } from '@vizo/shared';
import { describe, expect, it } from 'vitest';
import { verifyPassword } from '../src/auth';
import { run, type CliDeps } from '../src/cli';
import { MemoryStore } from '../src/memory';

function cli(inputs: string[] = []) {
  const store = new MemoryStore();
  const out: string[] = [];
  const asked: string[] = [];
  const deps: CliDeps = {
    store: async () => store,
    secret: async (p) => (asked.push(p), inputs.shift() ?? ''),
    tty: false,
    out: (l) => void out.push(l),
  };
  return { store, out, asked, go: (...argv: string[]) => run(argv, deps), deps };
}

describe('cli', () => {
  it('hash-password prints an ADMIN_PASSWORD_HASH that verifies, and refuses short passwords', async () => {
    const c = cli(['a long enough passphrase']);
    await c.go('hash-password');
    const line = c.out[0]!;
    expect(line.startsWith('ADMIN_PASSWORD_HASH=scrypt:')).toBe(true);
    expect(await verifyPassword('a long enough passphrase', line.slice('ADMIN_PASSWORD_HASH='.length))).toBe(true);
    expect(line).not.toContain('passphrase');
    await expect(cli(['short']).go('hash-password')).rejects.toThrow(/12 characters/);
    const tty = cli(['a long enough passphrase', 'different passphrase!']);
    tty.deps.tty = true;
    await expect(run(['hash-password'], tty.deps)).rejects.toThrow(/differ/);
  });

  it('totp-secret prints a secret and an otpauth URI', async () => {
    const c = cli();
    await c.go('totp-secret');
    expect(c.out[0]).toMatch(/^ADMIN_TOTP_SECRET=[A-Z2-7]{16,}$/);
    expect(c.out[1]).toMatch(/^otpauth:\/\/totp\/.*issuer=Vizo/);
  });

  it('create-project makes a project with a unique code and the starter tasks; list-projects shows it', async () => {
    const c = cli();
    await c.go('create-project', '--title', 'Al Fanar site', '--client', 'Fatima', '--kind', 'website');
    const code = /code: (\S+)/.exec(c.out[0]!)![1]!;
    expect(code).toMatch(PROJECT_CODE_RE);
    const [p] = await c.store.listProjects();
    expect(p).toMatchObject({ code, title: 'Al Fanar site', clientName: 'Fatima', kind: 'website', locale: 'en' });
    expect((await c.store.listTasks(p!.id)).length).toBe(10);
    await c.go('create-project', '--title', 'فيديو', '--client', 'فاطمة', '--kind', 'video', '--locale', 'ar');
    c.out.length = 0;
    await c.go('list-projects');
    expect(c.out).toHaveLength(2);
    expect(c.out.join('\n')).toContain(code);
    expect(c.out.join('\n')).toMatch(/website\s+0\/6\s+Al Fanar site/);
  });

  it('create-project validates its arguments', async () => {
    const c = cli();
    for (const args of [[], ['--title', 'T'], ['--title', 'T', '--client', 'C', '--kind', 'app'], ['--title', '  ', '--client', 'C', '--kind', 'video'], ['--title', 'T', '--client', 'C', '--kind', 'video', '--locale', 'fr']]) {
      await expect(c.go('create-project', ...args), args.join(' ')).rejects.toThrow(/usage/);
    }
    expect(await c.store.listProjects()).toEqual([]);
  });

  it('seed-demo is idempotent', async () => {
    const c = cli();
    await c.go('seed-demo');
    await c.go('seed-demo');
    expect(c.out).toEqual(['demo project created (code BAKE24)', 'demo project already exists']);
    expect((await c.store.listProjects()).map((p) => p.code)).toEqual(['BAKE24']);
  });

  it('help, and an error for unknown commands', async () => {
    const c = cli();
    await c.go();
    await c.go('help');
    expect(c.out[0]).toContain('hash-password');
    await expect(c.go('rm-rf')).rejects.toThrow(/unknown command/);
  });
});
