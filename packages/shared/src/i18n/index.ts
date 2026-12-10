/**
 * i18n resources. One JSON file per namespace per language; each screen group owns its namespace
 * (so parallel work never collides). `test/i18n.test.ts` enforces EN/AR key parity.
 *
 * Arabic plurals need _zero/_one/_two/_few/_many/_other (i18next CLDR suffixes); English only _one/_other.
 */
import enCommon from './en/common.json';
import enSite from './en/site.json';
import enHome from './en/home.json';
import enServices from './en/services.json';
import enContact from './en/contact.json';
import enBrief from './en/brief.json';
import enProjects from './en/projects.json';
import enTasks from './en/tasks.json';
import enChat from './en/chat.json';
import enSettings from './en/settings.json';
import enOnboarding from './en/onboarding.json';

import arCommon from './ar/common.json';
import arSite from './ar/site.json';
import arHome from './ar/home.json';
import arServices from './ar/services.json';
import arContact from './ar/contact.json';
import arBrief from './ar/brief.json';
import arProjects from './ar/projects.json';
import arTasks from './ar/tasks.json';
import arChat from './ar/chat.json';
import arSettings from './ar/settings.json';
import arOnboarding from './ar/onboarding.json';

export const NAMESPACES = [
  'common',
  'site',
  'home',
  'services',
  'contact',
  'brief',
  'projects',
  'tasks',
  'chat',
  'settings',
  'onboarding',
] as const;
export type Namespace = (typeof NAMESPACES)[number];
export const defaultNS: Namespace = 'common';

export const resources = {
  en: {
    common: enCommon,
    site: enSite,
    home: enHome,
    services: enServices,
    contact: enContact,
    brief: enBrief,
    projects: enProjects,
    tasks: enTasks,
    chat: enChat,
    settings: enSettings,
    onboarding: enOnboarding,
  },
  ar: {
    common: arCommon,
    site: arSite,
    home: arHome,
    services: arServices,
    contact: arContact,
    brief: arBrief,
    projects: arProjects,
    tasks: arTasks,
    chat: arChat,
    settings: arSettings,
    onboarding: arOnboarding,
  },
} as const;

/** English is the type source for typed `t()` keys (see apps/mobile i18next augmentation). */
export type Resources = typeof resources.en;
