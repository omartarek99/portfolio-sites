/**
 * The brief form's draft: a small, versioned, persisted store so closing the app (or the modal) never loses
 * what was typed. Everything read back from disk is re-validated, so a corrupt or old draft can't crash the form.
 */
import { File } from 'expo-file-system';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { z } from 'zod';
import { ALLOWED_MIME, BUDGETS, DEADLINES, LIMITS, SERVICES, SERVICE_CARDS, type Service } from '@vizo/shared';
import { newId } from '@/lib/outbox';
import { jsonStorage } from '@/lib/storage';
import type { PickedFile } from '@/lib/upload';

export const STEP_COUNT = 5;
/** index of the Review step */
export const LAST = STEP_COUNT - 1;

const picked = z.object({
  uri: z.string().min(1),
  name: z.string().min(1).max(200),
  size: z.number().int().positive().max(LIMITS.fileBytes),
  type: z.enum(ALLOWED_MIME),
});

/** Each field falls back on its own, so one bad value never throws away the rest of the draft. */
const Saved = z.object({
  step: z.number().int().min(0).max(LAST).catch(0),
  service: z.enum(SERVICES).nullable().catch(null),
  budget: z.enum(BUDGETS).nullable().catch(null),
  deadline: z.enum(DEADLINES).nullable().catch(null),
  name: z.string().max(LIMITS.name).catch(''),
  details: z.string().max(LIMITS.details).catch(''),
  files: z.array(picked).max(LIMITS.files).catch([]),
  /** idempotency key of the send in flight for THIS content; changes whenever the content does */
  jobId: z.string().min(8).max(64).nullable().catch(null),
});
export type Draft = z.infer<typeof Saved>;
export type Answers = Pick<Draft, 'service' | 'budget' | 'deadline' | 'name' | 'details'>;

const EMPTY: Draft = { step: 0, service: null, budget: null, deadline: null, name: '', details: '', files: [], jobId: null };

/** Furthest step the required answers allow (a draft can't skip service → budget → deadline). */
export const reach = (d: Pick<Draft, 'service' | 'budget' | 'deadline'>) => (!d.service ? 0 : !d.budget ? 1 : !d.deadline ? 2 : LAST);
/** Steps 1-3 need an answer; Details (optional) and Review never block. */
export const canNext = (d: Draft) => d.step >= 3 || reach(d) > d.step;
export const isDirty = (d: Draft) => !!(d.service || d.budget || d.deadline || d.name.trim() || d.details.trim() || d.files.length);

/**
 * Route-param validation (`/brief?service=…`, also reachable from deep links): a brief service, or the slug of a
 * service page ('web-app' → website). Anything else is ignored, never trusted.
 */
export function parseService(v: unknown): Service | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  if (typeof s !== 'string') return undefined;
  return SERVICES.find((x) => x === s) ?? SERVICE_CARDS.find((c) => c.slug === s)?.brief;
}

/** Append picked files: same name+size counts as the same file, and the total never exceeds the 3-file cap. */
export function mergeFiles(cur: PickedFile[], add: PickedFile[]): PickedFile[] {
  const out = [...cur];
  for (const f of add) if (out.length < LIMITS.files && !out.some((o) => o.name === f.name && o.size === f.size)) out.push(f);
  return out;
}

/** Cache files can vanish (storage pressure, "clear cache"); unknown ⇒ keep. */
const exists = (uri: string) => {
  try {
    return new File(uri).exists;
  } catch {
    return true;
  }
};

interface Store extends Draft {
  hydrated: boolean;
  /** change answers: a changed brief is a new brief, so the previous send key is dropped */
  set: (p: Partial<Answers>) => void;
  go: (step: number) => void;
  addFiles: (files: PickedFile[]) => void;
  removeFile: (uri: string) => void;
  /** drop attachments whose file is gone; returns how many */
  pruneMissing: () => number;
  /** idempotency key for sending the current content (stable across retries until the content changes) */
  begin: () => string;
  reset: () => void;
}

export const useBriefDraft = create<Store>()(
  persist(
    (set, get) => ({
      ...EMPTY,
      hydrated: false,
      set: (p) => set({ ...p, jobId: null }),
      go: (step) => set({ step: Math.max(0, Math.min(LAST, step)) }),
      addFiles: (files) => set((s) => ({ files: mergeFiles(s.files, files), jobId: null })),
      removeFile: (uri) => set((s) => ({ files: s.files.filter((f) => f.uri !== uri), jobId: null })),
      pruneMissing: () => {
        const keep = get().files.filter((f) => exists(f.uri));
        const gone = get().files.length - keep.length;
        if (gone) set({ files: keep, jobId: null });
        return gone;
      },
      begin: () => {
        const id = get().jobId ?? newId();
        set({ jobId: id });
        return id;
      },
      reset: () => set({ ...EMPTY }),
    }),
    {
      name: 'vizo.brief.draft',
      version: 1,
      storage: jsonStorage,
      // ponytail: persists on every keystroke (a ~2 KB async write) → debounce the storage adapter if profiling ever shows jank
      partialize: ({ step, service, budget, deadline, name, details, files, jobId }) => ({ step, service, budget, deadline, name, details, files, jobId }),
      merge: (saved, cur) => {
        const r = Saved.safeParse(saved);
        return r.success ? { ...cur, ...r.data, step: Math.min(r.data.step, reach(r.data)) } : cur;
      },
      onRehydrateStorage: () => () => useBriefDraft.setState({ hydrated: true }),
    },
  ),
);
