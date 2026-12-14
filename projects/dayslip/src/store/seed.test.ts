import { expect, test, vi } from 'vitest';

vi.stubGlobal('location', { pathname: '/', search: '', hash: '' });
vi.stubGlobal('navigator', { language: 'en' });

test('a first visit opens on a sample day', async () => {
  const { useStore } = await import('./index');
  const { tasks } = useStore.getState();
  expect(tasks).toHaveLength(5);
  expect(new Set(tasks.map((t) => t.date)).size).toBe(1);
});
