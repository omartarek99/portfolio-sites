/**
 * Rewrites incoming system URLs before the router sees them. The Arabic site mirrors every path under /ar
 * (https://vizo.qa/ar/p/AB12CD), but the app has no /ar routes — the language is a device preference —
 * so strip host + `/ar` and route the rest (/p/AB12CD). Non-http(s) URLs (vizo://…, push payloads) pass through.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  const m = /^https?:\/\/[^/?#]*(?:\/ar(?=[/?#]|$))?(.*)$/i.exec(path);
  if (!m) return path;
  const rest = m[1] ?? '';
  return rest.startsWith('/') ? rest : `/${rest}`;
}
