/**
 * Linked projects + their tokens.
 *  - The list (id, code, title, kind) is non-secret → zustand, persisted.
 *  - Tokens are secrets → expo-secure-store only (web QA: localStorage). If the secure store is
 *    unavailable the token lives in memory for this launch; it is never written to AsyncStorage.
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { LinkResult, ProjectKind } from '@vizo/shared';
import { queryClient, qk } from './queryClient';
import { jsonStorage } from './storage';

export interface LinkedProject {
  id: string;
  code: string;
  title: string;
  kind: ProjectKind;
}

interface SessionState {
  projects: LinkedProject[];
  activeId: string | null;
  hydrated: boolean;
}

export const useSession = create<SessionState>()(
  persist(
    (): SessionState => ({ projects: [], activeId: null, hydrated: false }),
    {
      name: 'vizo.session.v1',
      storage: jsonStorage,
      partialize: ({ projects, activeId }) => ({ projects, activeId }),
      onRehydrateStorage: () => () => useSession.setState({ hydrated: true }),
    },
  ),
);

/* ─────────────── token vault ─────────────── */

const mem = new Map<string, string>();
/** SecureStore keys allow only [A-Za-z0-9._-]; server ids are arbitrary strings. */
const vaultKey = (id: string) => `vizo.tok.${id.replace(/[^\w.-]/g, '_')}`;
const web = () => Platform.OS === 'web' && typeof localStorage !== 'undefined';

async function vaultGet(id: string): Promise<string | null> {
  try {
    if (web()) return localStorage.getItem(vaultKey(id));
    return await SecureStore.getItemAsync(vaultKey(id));
  } catch {
    return mem.get(id) ?? null;
  }
}
async function vaultSet(id: string, token: string | null) {
  try {
    if (web()) token === null ? localStorage.removeItem(vaultKey(id)) : localStorage.setItem(vaultKey(id), token);
    else if (token === null) await SecureStore.deleteItemAsync(vaultKey(id));
    else await SecureStore.setItemAsync(vaultKey(id), token);
    mem.delete(id);
  } catch {
    token === null ? mem.delete(id) : mem.set(id, token);
  }
}

/** Hot cache so the HTTP client doesn't hit the keystore on every request. */
const hot = new Map<string, string | null>();

export async function getToken(projectId: string): Promise<string | null> {
  if (hot.has(projectId)) return hot.get(projectId) ?? null;
  const t = await vaultGet(projectId);
  hot.set(projectId, t);
  return t;
}

/* ─────────────── actions ─────────────── */

const toLinked = ({ id, code, title, kind }: LinkResult['project']): LinkedProject => ({ id, code, title, kind });

export const session = {
  /** Store the token first, then expose the project, so no screen can see a project it can't call. */
  async link({ token, project }: LinkResult) {
    await vaultSet(project.id, token);
    hot.set(project.id, token);
    useSession.setState((s) => ({
      projects: [...s.projects.filter((p) => p.id !== project.id), toLinked(project)],
      activeId: project.id,
    }));
  },

  /**
   * Forget a project entirely: token, list entry and its cached data.
   * ponytail: the persisted query snapshot is rewritten within ~1 s (throttle); a kill inside that window leaves
   * orphaned cache until its 7-day expiry. Sweep unknown project ids at boot if that ever matters.
   */
  async unlink(id: string) {
    await session.dropToken(id);
    queryClient.removeQueries({ queryKey: qk.project(id) });
    useSession.setState((s) => {
      const projects = s.projects.filter((p) => p.id !== id);
      return { projects, activeId: s.activeId === id ? (projects[0]?.id ?? null) : s.activeId };
    });
  },

  /** 401 handler: the token is stale, drop it but keep the project so the UI can prompt re-linking. */
  async dropToken(id: string) {
    hot.set(id, null);
    await vaultSet(id, null);
  },

  setActive(id: string) {
    if (useSession.getState().projects.some((p) => p.id === id)) useSession.setState({ activeId: id });
  },
};

export const useActiveProject = (): LinkedProject | null =>
  useSession((s) => s.projects.find((p) => p.id === s.activeId) ?? null);
