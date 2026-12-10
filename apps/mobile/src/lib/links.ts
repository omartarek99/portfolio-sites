/** Opening things outside the app. Only https / mailto / tel go through; everything else is refused. */
import { Linking } from 'react-native';
import { GREETING, mailUrl, telUrl, waUrl } from '@vizo/shared';
import { currentLang } from './prefs';

/**
 * https needs a host without credentials (`https://good.com@evil.com` is refused); mailto/tel are plain.
 * `wa.me` links are https, so they pass the first branch. No control chars or whitespace anywhere.
 */
const SAFE = /^(?:https:\/\/[^\s/?#@\\]+(?:[/?#]\S*)?|mailto:\S+|tel:\+?\d{3,})$/i;
export const isSafeUrl = (url: string) => !/[\u0000-\u001f\u007f]/.test(url) && SAFE.test(url);

/** Resolves true if the OS accepted the link. Never throws. */
export async function openExternal(url: string): Promise<boolean> {
  if (!isSafeUrl(url)) return false;
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

export const openMail = (subject?: string) => openExternal(mailUrl(subject));
export const openCall = () => openExternal(telUrl());

/** wa.me with the site's greeting for the current language; falls back to email if it can't be opened. */
export async function openWhatsApp(text?: string): Promise<boolean> {
  try {
    if (await openExternal(waUrl(text ?? GREETING[currentLang()]))) return true;
  } catch {
    /* un-encodable text → fall through to mail */
  }
  return openMail();
}

/** True when `url` is an https page on the same host as `home` (the in-app site viewer stays on its own site). */
export function sameSite(url: string, home: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.host === new URL(home).host;
  } catch {
    return false;
  }
}
