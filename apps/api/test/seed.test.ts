import { Activity, DEMO_CODE, FileItem, Message, NotificationPrefs, ProjectOverview, Task } from '@vizo/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { seedDemo } from '../src/seed';
import { makeApp, type H } from './helpers';

let h: H;
afterEach(() => h.app.close());

describe('demo seed (SEED_DEMO=1 / cli seed-demo)', () => {
  it('creates BAKE24 once, and the app can link and read every screen from it', async () => {
    h = await makeApp();
    expect(await seedDemo(h.store)).toBe(true);
    expect(await seedDemo(h.store)).toBe(false);
    expect(await h.store.listProjects()).toHaveLength(1);

    const link = (await h.call('POST', '/v1/projects/link', { body: { code: DEMO_CODE }, idem: false })).json<{ token: string; project: { id: string } }>();
    const id = link.project.id;
    const get = async (path: string) => (await h.call('GET', `/v1/projects/${id}${path}`, { token: link.token })).json();
    const ov = ProjectOverview.parse(await get('/overview'));
    expect(ov.project.unread).toEqual({ chat: 2, tasks: 1 }); // the demo's "2 unread messages, 1 changed task"
    expect(ov.waitingOnMe.length).toBeGreaterThan(0);
    expect(z.array(Task).parse(await get('/tasks')).length).toBeGreaterThanOrEqual(ov.totalCount); // pending requests are listed but not counted
    expect(z.array(Message).parse(await get('/messages')).length).toBeGreaterThan(2);
    const files = z.array(FileItem).parse(await get('/files'));
    expect(files.length).toBeGreaterThan(0);
    expect(z.array(Activity).parse(await get('/activity')).length).toBeGreaterThan(0);
    expect(NotificationPrefs.parse(await get('/prefs'))).toBeTruthy();
  });
});
