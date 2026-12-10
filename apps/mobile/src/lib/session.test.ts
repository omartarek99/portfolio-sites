import AsyncStorage from '@react-native-async-storage/async-storage';
import { demoData, type LinkResult } from '@vizo/shared';
import { queryClient, qk } from './queryClient';
import { getToken, session, useSession } from './session';

jest.mock('expo-secure-store', () => {
  const vault = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => vault.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void vault.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void vault.delete(k)),
  };
});

const result = (id: string, token: string): LinkResult => ({ token, project: { ...demoData('en').project, id } });
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(async () => {
  useSession.setState({ projects: [], activeId: null });
  queryClient.clear();
  await AsyncStorage.clear();
});

describe('session', () => {
  it('stores the token in the secure store only — never in AsyncStorage', async () => {
    await session.link(result('prj_a', 'SECRET-TOKEN-A'));
    await tick(); // let the persist middleware write
    const disk = JSON.stringify(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys()));

    expect(await getToken('prj_a')).toBe('SECRET-TOKEN-A');
    expect(disk).toContain('prj_a'); // the project list IS persisted…
    expect(disk).not.toContain('SECRET-TOKEN-A'); // …the secret is not
    expect(useSession.getState()).toMatchObject({ activeId: 'prj_a', projects: [{ id: 'prj_a', kind: 'website' }] });
  });

  it('re-linking replaces the project and token instead of duplicating', async () => {
    await session.link(result('prj_a', 'old'));
    await session.link(result('prj_a', 'new'));
    expect(useSession.getState().projects).toHaveLength(1);
    expect(await getToken('prj_a')).toBe('new');
  });

  it('dropToken (401) keeps the project so the UI can prompt re-linking', async () => {
    await session.link(result('prj_a', 'stale'));
    await session.dropToken('prj_a');
    expect(await getToken('prj_a')).toBeNull();
    expect(useSession.getState().projects.map((p) => p.id)).toEqual(['prj_a']);
  });

  it('unlink forgets token, list entry and cached data, and falls back to another project', async () => {
    await session.link(result('prj_a', 'A'));
    await session.link(result('prj_b', 'B'));
    queryClient.setQueryData(qk.tasks('prj_a'), [1]);
    queryClient.setQueryData(qk.tasks('prj_b'), [2]);

    await session.unlink('prj_b'); // the active one
    expect(await getToken('prj_b')).toBeNull();
    expect(queryClient.getQueryData(qk.tasks('prj_b'))).toBeUndefined();
    expect(queryClient.getQueryData(qk.tasks('prj_a'))).toEqual([1]); // other projects untouched
    expect(useSession.getState()).toMatchObject({ activeId: 'prj_a' });

    await session.unlink('prj_a');
    expect(useSession.getState()).toMatchObject({ projects: [], activeId: null });
  });

  it('setActive ignores unknown projects', async () => {
    await session.link(result('prj_a', 'A'));
    session.setActive('nope');
    expect(useSession.getState().activeId).toBe('prj_a');
  });
});
