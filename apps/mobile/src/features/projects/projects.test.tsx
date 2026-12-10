import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import i18next from 'i18next';
import { ACTIVITY_TYPES, ApiError, DEMO_CODE, demoData, resources, type ProjectOverview, type VizoApi } from '@vizo/shared';
import { createDemoApi } from '@/lib/demoApi';
import { qk } from '@/lib/queries';
import { resolvePushTarget } from '@/lib/push';
import { useSession } from '@/lib/session';
import { activitySentence } from './activity';
import { applyApproval, useApprove } from './feedback';
import { linkByCode } from './link';

jest.mock('expo-secure-store', () => {
  const vault = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => vault.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void vault.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void vault.delete(k)),
  };
});

const mockApi: { current?: Partial<VizoApi> } = {};
jest.mock('@/lib/api', () => ({ ...jest.requireActual('@/lib/api'), useApi: () => mockApi.current }));

describe('linkByCode', () => {
  beforeEach(() => useSession.setState({ projects: [], activeId: null }));

  it('links the demo code from forgiving input and makes it active', async () => {
    const r = await linkByCode(createDemoApi('en'), ` ${DEMO_CODE.slice(0, 3).toLowerCase()}-${DEMO_CODE.slice(3)} `);
    expect(r).toMatchObject({ ok: true });
    expect(useSession.getState().activeId).toBe(r.ok && r.id);
  });

  it('refuses malformed codes without a request, maps server errors to our own keys', async () => {
    const linkProject = jest.fn();
    expect(await linkByCode({ linkProject } as unknown as VizoApi, 'AB10CD')).toEqual({ ok: false, error: 'invalid' }); // 0 and 1 never occur
    expect(await linkByCode({ linkProject } as unknown as VizoApi, 'ABC')).toEqual({ ok: false, error: 'invalid' });
    expect(linkProject).not.toHaveBeenCalled();

    expect(await linkByCode(createDemoApi('en'), 'ZZZZZZ')).toEqual({ ok: false, error: 'notFound' });
    const failing = (code: ApiError['code']) => ({ linkProject: () => Promise.reject(new ApiError(code)) }) as unknown as VizoApi;
    expect(await linkByCode(failing('rate_limited'), 'ZZZZZZ')).toEqual({ ok: false, error: 'rateLimited' });
    expect(await linkByCode(failing('offline'), 'ZZZZZZ')).toEqual({ ok: false, error: 'offline' });
    expect(useSession.getState().projects).toEqual([]);
  });
});

describe('resolvePushTarget (allow-list)', () => {
  const linked = ['prj_a'];
  it('follows only in-app project routes of a linked project', () => {
    expect(resolvePushTarget('/project/prj_a/task/tsk_1', linked)).toMatchObject({ projectId: 'prj_a', at: '/project/prj_a/task/tsk_1' });
    expect(resolvePushTarget('/project/prj_a/thread/milestone/design', linked)?.routes).toHaveLength(2);
    expect(resolvePushTarget('/project/prj_a/chat', linked)).toMatchObject({ projectId: 'prj_a', at: '/projects/chat' });
    expect(resolvePushTarget('/project/prj_a/file/fil_1', linked)).not.toBeNull();
    expect(resolvePushTarget('/(tabs)/projects/activity', linked)).toMatchObject({ at: '/projects/activity' });
  });
  it.each([
    'https://evil.example/project/prj_a/chat',
    '//evil.example/projects',
    '/project/prj_b/chat', // not linked here
    '/project/prj_a/chat?x=1',
    '/project/prj_a/../settings',
    '/project/prj_a/thread/bundle/x',
    '/settings',
    'javascript:alert(1)',
    `/project/prj_a/task/${'x'.repeat(300)}`,
    42,
    undefined,
  ])('rejects %p', (raw) => expect(resolvePushTarget(raw, linked)).toBeNull());
});

describe('activitySentence', () => {
  const full = { taskKey: 'VZ-2', title: 'Logo', from: 'in_progress', to: 'client_review', fileName: 'a.pdf', milestone: 'design', rating: '5', threadKind: 'file', state: 'accepted', done: '1', next: '2', needed: '3' };
  it.each(['en', 'ar'] as const)('has a real sentence for every activity type (%s), with and without facts', async (lng) => {
    const i18n = i18next.createInstance();
    await i18n.init({ lng, resources, ns: ['projects'], defaultNS: 'projects', interpolation: { escapeValue: false } });
    const t = i18n.getFixedT(lng, 'projects');
    for (const type of ACTIVITY_TYPES) {
      for (const meta of [full, {}]) {
        const s = activitySentence(t, { type, meta }, 'website');
        expect(s).not.toMatch(/activity\.|milestone\.|\{\{/); // a missing key comes back as the key itself
      }
    }
  });
});

describe('approve', () => {
  const base = demoData('en').project;
  const overview = (): ProjectOverview => ({ project: base, doneCount: 0, totalCount: 0, lastDone: [], next: [], waitingOnMe: [] });
  const current = (o?: ProjectOverview) => o?.project.milestones.find((m) => m.status === 'current')?.key;

  it('applyApproval completes only the current step and advances the next', () => {
    const o = overview();
    const key = current(o)!;
    const next = applyApproval(o, key, 4);
    expect(next.project.milestones.find((m) => m.key === key)).toMatchObject({ status: 'done', rating: 4 });
    expect(current(next)).not.toBe(key);
    expect(applyApproval(o, 'brief')).toBe(o); // already done → no-op
  });

  it('patches the cache optimistically and rolls back when the call fails', async () => {
    const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const o = overview();
    const key = current(o)!;
    qc.setQueryData(qk.overview(base.id), o);
    let reject!: (e: unknown) => void;
    mockApi.current = { submitFeedback: () => new Promise((_, r) => (reject = r)), getOverview: () => new Promise(() => {}) };
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { result, unmount } = await renderHook(() => useApprove(base.id), { wrapper });

    await act(async () => result.current.mutate({ key, rating: 5 }));
    await waitFor(() => expect(current(qc.getQueryData(qk.overview(base.id)))).not.toBe(key));
    await act(async () => reject(new ApiError('conflict')));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(current(qc.getQueryData(qk.overview(base.id)))).toBe(key);
    await unmount();
    qc.clear();
  });
});
