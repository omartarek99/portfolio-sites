import 'i18next';
import type { Resources, defaultNS } from '@vizo/shared';

/** English JSON is the source of truth for typed keys: t('home:hero.cta') fails to compile if it doesn't exist. */
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: typeof defaultNS;
    resources: Resources;
    returnNull: false;
  }
}
