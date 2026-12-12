/**
 * Message formatting: `*bold*`, `_italic_`, `` `code` ``, https links and @mentions. One regex, one pass, no nesting.
 * ponytail: no nested styles (`*bold _italic_*` shows the inner marks literally) → switch to a real parser if clients ask.
 */
import type { Role } from '@vizo/shared';
import { isSafeUrl } from '@/lib/links';

export type Span =
  | { t: 'text' | 'bold' | 'italic' | 'code'; v: string }
  | { t: 'link'; v: string; href: string }
  | { t: 'mention'; v: string; role: Role };

/** Letters/digits of ANY script (Arabic included) — `\b` is ASCII-only, so it can't delimit Arabic words. */
const W = String.raw`\p{L}\p{N}_`;
const RE = new RegExp(
  [
    '`([^`\\n]+)`', // 1 code (wins over everything inside it)
    `(?<![${W}*])\\*(?=\\S)([^*\\n]*?\\S)\\*(?![${W}*])`, // 2 bold: not inside words (2*3*4), no spaces hugging the marks
    `(?<![${W}])_(?=\\S)([^_\\n]*?\\S)_(?![${W}])`, // 3 italic: snake_case stays as is
    '(https:\\/\\/[^\\s<>]+)', // 4 link
    `(?<![${W}@])(@(?:vizo|omar|client|عمر))(?![${W}])`, // 5 mention (a@omar.com is an email, not a mention)
  ].join('|'),
  'giu',
);
/** Punctuation that ends a sentence rather than a URL. */
const TRAIL = /[.,;:!?)\]}'"»،؛؟]+$/u;

export function parseFormat(src: string): Span[] {
  const out: Span[] = [];
  const text = (v: string) => {
    if (!v) return;
    const last = out[out.length - 1];
    if (last?.t === 'text') last.v += v;
    else out.push({ t: 'text', v });
  };
  let at = 0;
  for (const m of src.matchAll(RE)) {
    const i = m.index ?? 0;
    text(src.slice(at, i));
    at = i + m[0].length;
    if (m[1] !== undefined) out.push({ t: 'code', v: m[1] });
    else if (m[2] !== undefined) out.push({ t: 'bold', v: m[2] });
    else if (m[3] !== undefined) out.push({ t: 'italic', v: m[3] });
    else if (m[4] !== undefined) {
      const url = m[4].replace(TRAIL, '');
      if (isSafeUrl(url)) {
        out.push({ t: 'link', v: url, href: url });
        text(m[4].slice(url.length));
      } else text(m[4]); // unsafe (credentials in the authority…) → inert text
    } else out.push({ t: 'mention', v: m[5]!, role: m[5]!.toLowerCase() === '@client' ? 'client' : 'omar' });
  }
  text(src.slice(at));
  return out;
}

/** Roles addressed by @mentions — sent as `mentions` so the server notifies them (its own parser misses Arabic names). */
export const mentionRoles = (body: string): Role[] => [
  ...new Set(parseFormat(body).flatMap((s) => (s.t === 'mention' ? [s.role] : []))),
];

/** What a screen reader (or a notification) should say: marks removed. */
export const plainText = (body: string) => parseFormat(body).map((s) => s.v).join('');

export const linksOf = (body: string): string[] => [
  ...new Set(parseFormat(body).flatMap((s) => (s.t === 'link' ? [s.href] : []))),
];
