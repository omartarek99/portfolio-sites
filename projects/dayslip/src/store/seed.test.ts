import { expect, test, vi } from 'vitest';

vi.stubGlobal('location', { pathname: '/', search: '', hash: '' });
vi.stubGlobal('navigator', { language: 'en' });

test('a first visit opens on a sample day', async () => {
  const { useStore } = await import('./index');
  const { tasks } = useStore.getState();
  expect(tasks).toHaveLength(5);
  expect(new Set(tasks.map((t) => t.date)).size).toBe(1);
});

test('imported tasks from a day that has passed move to today', async () => {
  const { useStore, useClock, exportData } = await import('./index');
  const today = useClock.getState().today;
  const data = JSON.parse(exportData());
  data.tasks = [{ ...data.tasks[0], id: 'old', date: '2020-01-06', start: 540, done: false }];
  expect(useStore.getState().importData(JSON.stringify(data))).toBe(true);
  const t = useStore.getState().tasks.find((x) => x.id === 'old')!;
  expect(t.date >= today).toBe(true);
  expect(t.start).toBeNull();
  expect(t.rollovers).toBe(data.tasks[0].rollovers + 1);
});
