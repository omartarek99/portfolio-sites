import { kv } from '@/lib/storage';
import { validatePick } from '@/lib/upload';
import { LAST, canNext, isDirty, mergeFiles, parseService, reach, useBriefDraft } from './draft';

const KEY = 'vizo.brief.draft';
const MB = 1024 * 1024;
const file = (name: string, size = 1000) => ({ uri: `file:///cache/${name}`, name, size, type: 'image/png' as const });
const tick = () => new Promise((r) => setTimeout(r, 0));
const draft = () => useBriefDraft.getState();

beforeEach(async () => {
  draft().reset();
  await tick();
  await kv.clear();
});

/** "Next launch": keep what is on disk, forget memory, hydrate again. */
async function relaunch() {
  const raw = await kv.getItem(KEY);
  useBriefDraft.setState({ hydrated: false });
  draft().reset(); // wipes memory (and, through persist, disk) …
  await kv.setItem(KEY, raw ?? ''); // … so put the old bytes back
  await useBriefDraft.persist.rehydrate();
}

describe('brief draft store', () => {
  it('persists after every change and restores it on the next launch', async () => {
    draft().set({ service: 'video', budget: 'lt500' });
    draft().go(2);
    draft().addFiles([file('a.png')]);
    await tick();
    await relaunch();
    expect(draft()).toMatchObject({ hydrated: true, step: 2, service: 'video', budget: 'lt500', deadline: null, files: [file('a.png')] });
  });

  it('reset empties the form but keeps it usable', async () => {
    draft().set({ service: 'website', name: 'Sara' });
    draft().go(3);
    draft().begin();
    draft().reset();
    expect(draft()).toMatchObject({ step: 0, service: null, name: '', files: [], jobId: null });
    expect(isDirty(draft())).toBe(false);
    await tick();
    await relaunch();
    expect(draft().service).toBeNull(); // the reset was persisted too
  });

  it('re-validates whatever it reads from disk: bad fields fall back one by one, steps cannot skip answers', async () => {
    await kv.setItem(
      KEY,
      JSON.stringify({ version: 1, state: { step: 4, service: 'hacked', budget: 'lt500', name: 'x'.repeat(500), files: [{ uri: 'a' }], jobId: 7 } }),
    );
    await useBriefDraft.persist.rehydrate();
    expect(draft()).toMatchObject({ step: 0, service: null, budget: 'lt500', name: '', files: [], jobId: null });

    await kv.setItem(KEY, '{not json');
    useBriefDraft.setState({ hydrated: false });
    await useBriefDraft.persist.rehydrate();
    expect(draft().hydrated).toBe(true); // a corrupt draft must never block the form
  });

  it('the send key is stable until the content changes (retries and double taps reuse it, edits get a new one)', () => {
    draft().set({ service: 'website', budget: 'unsure', deadline: 'asap' });
    const a = draft().begin();
    expect(draft().begin()).toBe(a);
    draft().set({ name: 'Omar' });
    expect(draft().jobId).toBeNull();
    expect(draft().begin()).not.toBe(a);
  });

  it('gates Next on the required answers and clamps the step', () => {
    expect(reach({ service: null, budget: null, deadline: null })).toBe(0);
    expect(reach({ service: 'video', budget: 'unsure', deadline: null })).toBe(2);
    expect(canNext(draft())).toBe(false);
    draft().set({ service: 'video' });
    expect(canNext(draft())).toBe(true);
    draft().go(99);
    expect(draft().step).toBe(LAST);
    draft().go(-3);
    expect(draft().step).toBe(0);
  });
});

describe('files', () => {
  it('caps the total at 3 and ignores the same file picked twice', () => {
    const out = mergeFiles([file('a.png')], [file('a.png'), file('b.png'), file('c.png'), file('d.png')]);
    expect(out.map((f) => f.name)).toEqual(['a.png', 'b.png', 'c.png']);
  });

  it('is checked for size, type and count the moment it is picked', () => {
    const png = (n: string, size = MB, mimeType = 'image/png') => ({ uri: `file:///cache/${n}`, name: n, size, mimeType });
    const r = validatePick([png('ok.png'), png('big.pdf', 11 * MB, 'application/pdf'), png('run.zip', MB, 'application/zip'), png('b.png'), png('c.png')], 1);
    expect(r.files.map((f) => f.name)).toEqual(['ok.png', 'b.png']); // 1 already attached + 2 = 3
    expect(r.rejected).toEqual([
      { name: 'big.pdf', code: 'size' },
      { name: 'run.zip', code: 'type' },
      { name: 'c.png', code: 'count' },
    ]);
  });
});

describe('route param', () => {
  it('accepts brief services and service-page slugs, ignores everything else', () => {
    expect(parseService('video')).toBe('video');
    expect(parseService(['presentation', 'x'])).toBe('presentation');
    expect(parseService('web-app')).toBe('website');
    expect(parseService('explainer-video')).toBe('video');
    for (const bad of [undefined, '', 'VIDEO', 'admin', '../../x', 42, null, {}, []]) expect(parseService(bad)).toBeUndefined();
  });
});
