/**
 * Typed href builders — the only place route strings live, so screens never hand-build paths.
 * Dynamic ids are passed as params (the router encodes them); nothing is interpolated into a path.
 *   router.push(routes.task(id, taskId))      <Link href={routes.service('website')} />
 */
import type { Href } from 'expo-router';
import type { ThreadRef } from '@vizo/shared';

export const routes = {
  // tabs & top level
  home: (): Href => '/(tabs)',
  services: (): Href => '/(tabs)/services',
  projects: (): Href => '/(tabs)/projects',
  contact: (): Href => '/(tabs)/contact',
  onboarding: (): Href => '/onboarding',
  settings: (): Href => '/settings',
  about: (): Href => '/about',
  pricing: (): Href => '/pricing',
  /** the site's account page (change password, sign out everywhere); visitors get the login page */
  account: (): Href => '/account',
  /** the site's request form; `service` is the website's key (websites, videos, presentations, …) */
  request: (service?: string): Href => (service ? { pathname: '/request', params: { service } } : '/request'),
  /** the request form for one package, by the website's name for it ("websites.business") */
  requestPlan: (plan: string): Href => ({ pathname: '/request', params: { plan } }),
  service: (slug: string): Href => ({ pathname: '/services/[slug]', params: { slug } }),
  /** in-app viewer for one of the showcase websites (by id, never a raw URL) */
  site: (id: string): Href => ({ pathname: '/site/[id]', params: { id } }),

  // project space: the 5 top tabs live inside the Projects bottom tab and act on the ACTIVE project (session state, no id in the URL);
  // detail screens below are root-stack routes and carry the project id.
  project: (): Href => '/(tabs)/projects',
  /** `filter` is a free-form hint for the tasks screen (e.g. 'waiting') */
  tasks: (filter?: string): Href => ({ pathname: '/(tabs)/projects/tasks', params: filter ? { filter } : {} }),
  chat: (): Href => '/(tabs)/projects/chat',
  files: (): Href => '/(tabs)/projects/files',
  activity: (): Href => '/(tabs)/projects/activity',
  task: (id: string, taskId: string): Href => ({ pathname: '/project/[id]/task/[taskId]', params: { id, taskId } }),
  thread: (id: string, kind: ThreadRef['kind'], threadId: string): Href => ({
    pathname: '/project/[id]/thread/[kind]/[threadId]',
    params: { id, kind, threadId },
  }),
  file: (id: string, fileId: string): Href => ({ pathname: '/project/[id]/file/[fileId]', params: { id, fileId } }),

  /** deep link target: https://vizo.qa/p/AB12CD → link a project by code (validated by the screen) */
  link: (code: string): Href => ({ pathname: '/p/[code]', params: { code } }),
} as const;
