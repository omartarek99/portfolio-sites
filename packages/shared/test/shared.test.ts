import { describe, expect, it, vi } from 'vitest';
import {
  Activity, ApiError, BriefInput, FileItem, MilestoneFeedback, Message, Project, Task, TaskAction,
  DEMO_CODE, briefMessage, createHttpApi, demoData, inQuietHours, isProjectCode, makeCode, makeRefCode,
  milestoneLabelKey, normalizeCode, parseMentions, resources, summarize, waUrl, REF_CODE_RE, PROJECT_CODE_RE,
  isWaitingOnClient, currentStep, PRICES, usd,
} from '../src';

describe('codes', () => {
  it('makeCode only uses unambiguous characters and is 6 long', () => {
    let i = 0;
    const code = makeCode(() => i++ % 32);
    expect(code).toMatch(PROJECT_CODE_RE);
    expect(makeRefCode(() => 3)).toMatch(REF_CODE_RE);
  });
  it('normalizeCode forgives spaces, dashes and case', () => {
    expect(normalizeCode(' ab 12-cd ')).toBe('AB12CD');
    expect(isProjectCode('bake24')).toBe(true);
    expect(isProjectCode('BAKE0O')).toBe(false); // 0 and O are not in the alphabet
    expect(isProjectCode('BAKE2')).toBe(false);
  });
  it('the demo code is itself valid', () => expect(isProjectCode(DEMO_CODE)).toBe(true));
});

describe('demo data', () => {
  for (const locale of ['en', 'ar'] as const) {
    it(`validates against every schema (${locale})`, () => {
      const d = demoData(locale, new Date('2026-12-09T10:00:00Z'));
      Project.parse(d.project);
      d.tasks.forEach((t) => Task.parse(t));
      d.messages.forEach((m) => Message.parse(m));
      d.files.forEach((f) => FileItem.parse(f));
      d.activity.forEach((a) => Activity.parse(a));
    });
  }
  it('is deterministic for a fixed now', () => {
    const now = new Date('2026-12-09T10:00:00Z');
    expect(demoData('en', now)).toEqual(demoData('en', now));
  });
});

describe('summarize', () => {
  const { project, tasks } = demoData('en', new Date('2026-12-09T10:00:00Z'));
  const o = summarize(project, tasks);
  it('lists what is waiting on the client (assigned to them or in client review)', () => {
    expect(o.waitingOnMe.map((t) => t.key).sort()).toEqual(['VZ-1', 'VZ-2', 'VZ-4']);
  });
  it('pending requests do not count toward progress', () => {
    expect(o.totalCount).toBe(11); // 12 tasks minus the pending request
    expect(o.doneCount).toBe(3);
    expect(o.project.percentDone).toBe(27);
  });
  it('last done is newest-first and max 3; step index is the current milestone', () => {
    expect(o.lastDone.length).toBeLessThanOrEqual(3);
    expect(currentStep(project)).toBe(3);
  });
  it('a request is never "waiting on me"', () => {
    const req = tasks.find((t) => t.isRequest)!;
    expect(isWaitingOnClient({ ...req, assignee: 'client' })).toBe(false);
  });
});

describe('validation rules', () => {
  it('brief: rejects >3 files, bad budget; defaults files to []', () => {
    const ok = BriefInput.parse({ service: 'website', budget: 'unsure', deadline: 'flexible', locale: 'en' });
    expect(ok.files).toEqual([]);
    expect(BriefInput.safeParse({ ...ok, budget: 'nope' }).success).toBe(false);
    const f = { key: 'k', name: 'a.png', size: 10, type: 'image/png' };
    expect(BriefInput.safeParse({ ...ok, files: [f, f, f, f] }).success).toBe(false);
    expect(BriefInput.safeParse({ ...ok, files: [{ ...f, size: 11 * 1024 * 1024 }] }).success).toBe(false);
    expect(BriefInput.safeParse({ ...ok, files: [{ ...f, type: 'application/x-msdownload' }] }).success).toBe(false);
  });
  it('feedback: "changes" needs a note, "approve" does not', () => {
    expect(MilestoneFeedback.safeParse({ type: 'changes' }).success).toBe(false);
    expect(MilestoneFeedback.safeParse({ type: 'changes', note: 'x' }).success).toBe(true);
    expect(MilestoneFeedback.safeParse({ type: 'approve', rating: 5 }).success).toBe(true);
    expect(MilestoneFeedback.safeParse({ type: 'approve', rating: 6 }).success).toBe(false);
  });
  it('task actions are a closed set', () => {
    expect(TaskAction.safeParse({ action: 'approve' }).success).toBe(true);
    expect(TaskAction.safeParse({ action: 'delete' }).success).toBe(false);
    expect(TaskAction.safeParse({ action: 'changes' }).success).toBe(false);
  });
});

describe('helpers', () => {
  it('milestone labels: video says script/production', () => {
    expect(milestoneLabelKey('video', 'design')).toBe('script');
    expect(milestoneLabelKey('video', 'build')).toBe('production');
    expect(milestoneLabelKey('website', 'design')).toBe('design');
  });
  it('parseMentions', () => {
    expect(parseMentions('hi @omar and @CLIENT')).toEqual(['omar', 'client']);
    expect(parseMentions('mail me@omar.com')).toEqual([]);
  });
  it('quiet hours wrap past midnight in Qatar time', () => {
    const q = { from: '22:00', to: '08:00' };
    expect(inQuietHours(new Date('2026-12-09T20:00:00Z'), q)).toBe(true); // 23:00 AST
    expect(inQuietHours(new Date('2026-12-09T05:00:00Z'), q)).toBe(false); // 08:00 AST
    expect(inQuietHours(new Date('2026-12-09T09:00:00Z'), q)).toBe(false); // 12:00 AST
  });
  it('whatsapp URLs encode text and never leak raw newlines/spaces', () => {
    const u = waUrl('Hi Vizo!\nمرحبًا');
    expect(u.startsWith('https://wa.me/97477418054?text=')).toBe(true);
    expect(u).not.toMatch(/[\s\n]/);
    const m = briefMessage({ name: ' Fatima ', details: 'x'.repeat(900) }, 'VZ-ABCDEF', {
      intro: 'I sent a brief', ref: 'Ref', service: 'Service', budget: 'Budget', deadline: 'Deadline', name: 'Name', details: 'Details',
      values: { service: 'Website', budget: 'Unsure', deadline: 'Flexible' },
    });
    expect(m).toContain('Ref: VZ-ABCDEF');
    expect(m).toContain('Name: Fatima');
    expect(m.length).toBeLessThan(900);
  });
});

describe('prices', () => {
  it('match the website, in dollars, with one featured package per group', () => {
    const shown = PRICES.flatMap((g) => g.plans.map((p) => `${usd(p.min)}-${usd(p.max)}${p.plus ? '+' : ''}`));
    expect(shown).toEqual(['$500-$1,250', '$1,750-$4,000', '$1,900-$6,000+', '$60-$115', '$115-$290', '$290-$700+']);
    expect(PRICES.map((g) => g.plans.filter((p) => p.featured).length)).toEqual([1, 1]);
  });
});

describe('createHttpApi', () => {
  const mk = (fetchImpl: typeof fetch, extra = {}) =>
    createHttpApi({ baseUrl: 'https://api.test/', getToken: () => 'tok', fetchImpl, ...extra });

  it('sends auth, idempotency key and query string', async () => {
    const f = vi.fn(async () => new Response('[]', { status: 200 }));
    await mk(f as never).listMessages('p1', { threadKind: 'task', threadId: 't1', limit: 20 });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.test/v1/projects/p1/messages?threadKind=task&threadId=t1&limit=20');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    await mk(f as never).createBrief({ service: 'video', budget: 'unsure', deadline: 'asap', locale: 'ar' }, 'idem-1');
    expect(((f.mock.calls[1] as unknown as [string, RequestInit])[1].headers as Record<string, string>)['Idempotency-Key']).toBe('idem-1');
  });
  it('maps network failure → offline (retryable)', async () => {
    const api = mk((async () => { throw new TypeError('Network request failed'); }) as never);
    const e = await api.getOverview('p1').catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.code).toBe('offline');
    expect(e.retryable).toBe(true);
  });
  it('maps 401 → unauthorized + onUnauthorized; 429 → rate_limited retryable; 400 not retryable', async () => {
    const onUnauthorized = vi.fn();
    const res = (status: number, body: object) => (async () => new Response(JSON.stringify(body), { status })) as never;
    const a = await mk(res(401, { error: 'unauthorized' }), { onUnauthorized }).listTasks('p1').catch((x) => x);
    expect(a.code).toBe('unauthorized');
    expect(onUnauthorized).toHaveBeenCalledWith('p1');
    const b = await mk(res(429, { error: 'rate_limited' })).linkProject('BAKE24').catch((x) => x);
    expect(b.retryable).toBe(true);
    const c = await mk(res(400, { error: 'invalid' })).linkProject('x').catch((x) => x);
    expect(c.retryable).toBe(false);
    const d = await mk((async () => new Response('<html>', { status: 502 })) as never).listFiles('p1').catch((x) => x);
    expect(d.code).toBe('server');
  });
});

/** Every EN key exists in AR and vice-versa (ignoring plural suffixes, which differ by language). */
describe('i18n parity', () => {
  const flat = (o: unknown, p = ''): string[] =>
    o && typeof o === 'object'
      ? Object.entries(o).flatMap(([k, v]) => flat(v, p ? `${p}.${k}` : k))
      : [p.replace(/_(zero|one|two|few|many|other)$/, '')];
  for (const ns of Object.keys(resources.en) as (keyof typeof resources.en)[]) {
    it(`namespace "${ns}" has identical keys in en and ar`, () => {
      const en = new Set(flat(resources.en[ns]));
      const ar = new Set(flat(resources.ar[ns]));
      expect([...en].filter((k) => !ar.has(k))).toEqual([]);
      expect([...ar].filter((k) => !en.has(k))).toEqual([]);
    });
  }
  it('Arabic never contains placeholder-looking English leftovers like "TODO"', () => {
    const values = JSON.stringify(resources.ar, (_k, v) => v).replace(/"[^"]*":/g, ''); // values only, not keys like "todo"
    expect(values).not.toMatch(/TODO|lorem/i);
  });
});
