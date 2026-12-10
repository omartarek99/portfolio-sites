import { useCallback, useRef, useState } from 'react';
import { ApiError, isProjectCode, normalizeCode, type VizoApi } from '@vizo/shared';
import { useApi } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { registerDevice } from '@/lib/push';
import { queryClient, qk } from '@/lib/queryClient';
import { session } from '@/lib/session';

/** Keys under `projects:link.errors.*` — our own copy, never the server's message. */
export type LinkError = 'invalid' | 'notFound' | 'rateLimited' | 'offline' | 'server' | 'generic';
export type LinkOutcome = { ok: true; id: string; title: string } | { ok: false; error: LinkError };

export function linkError(e: unknown): LinkError {
  if (!(e instanceof ApiError)) return 'generic';
  switch (e.code) {
    case 'invalid':
      return 'invalid';
    case 'not_found':
      return 'notFound';
    case 'rate_limited':
      return 'rateLimited';
    case 'offline':
      return 'offline';
    case 'server':
      return 'server';
    default:
      return 'generic';
  }
}

/**
 * Typed text / deep-link param → linked project. Normalises ("ab 12-cd" → AB12CD), refuses malformed codes without
 * touching the network, then: exchange the code for a token → store it and make the project active (session.link does both) → refresh its cached queries
 * → register this device for push if notifications are already allowed.
 */
export async function linkByCode(api: VizoApi, input: string): Promise<LinkOutcome> {
  const code = normalizeCode(input);
  if (!isProjectCode(code)) return { ok: false, error: 'invalid' };
  try {
    const r = await api.linkProject(code);
    await session.link(r);
    void queryClient.invalidateQueries({ queryKey: qk.project(r.project.id) }); // a re-link (expired access) refreshes stale errors
    void registerDevice(r.project.id);
    return { ok: true, id: r.project.id, title: r.project.title };
  } catch (e) {
    return { ok: false, error: linkError(e) };
  }
}

/** Shared by the entry field and the `/p/<code>` deep link. Double submits share one request. */
export function useLinkProject() {
  const api = useApi();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<LinkError | null>(null);
  const inflight = useRef<Promise<LinkOutcome> | null>(null);

  const link = useCallback(
    (input: string): Promise<LinkOutcome> => {
      if (inflight.current) return inflight.current;
      setPending(true);
      setError(null);
      const run = linkByCode(api, input).then((r) => {
        inflight.current = null;
        setPending(false);
        if (r.ok) haptics.success();
        else setError(r.error);
        return r;
      });
      inflight.current = run;
      return run;
    },
    [api],
  );

  return { link, pending, error, clearError: useCallback(() => setError(null), []) };
}
