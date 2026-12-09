/** The screens of the app, by path, each with its navigation label key (`nav.<key>`). */
const SCREENS: [RegExp, string][] = [
  [/^\/week(\/|$)/, 'week'],
  [/^\/dump(\/|$)/, 'dump'],
  // "receipts" (the archive) before "receipt", which is a prefix of it
  [/^\/receipts(\/|$)/, 'archive'],
  [/^\/receipt(\/|$)/, 'receipt'],
  [/^\/memories(\/|$)/, 'memories'],
  [/^\/board(\/|$)/, 'board'],
  [/^\/settings(\/|$)/, 'settings'],
];

/** The navigation label key of the screen a path belongs to, or null for the home screen. */
export function navKeyFor(pathname: string): string | null {
  return SCREENS.find(([pattern]) => pattern.test(pathname))?.[1] ?? null;
}
