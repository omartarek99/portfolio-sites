/** Board | List choice, remembered across launches (device preference, not project data). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { jsonStorage } from '@/lib/storage';

export type TasksView = 'board' | 'list';

export const useTasksView = create<{ view: TasksView; setView: (v: TasksView) => void }>()(
  persist((set) => ({ view: 'board', setView: (view) => set({ view }) }), {
    name: 'vizo.tasks.view.v1',
    storage: jsonStorage,
    partialize: ({ view }) => ({ view }),
  }),
);
