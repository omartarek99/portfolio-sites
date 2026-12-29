import { splitLinks } from '@/lib/portal/request'

/**
 * A message or enquiry with its uploaded files as links. They go through `/api/file`, which checks who
 * is asking; the storage address itself never reaches the page.
 */
export function TextWithFiles({ kind, id, text }: { kind: 'message' | 'lead'; id: string; text: string }) {
  return splitLinks(text).map((part, i) =>
    i % 2 ? (
      <a key={i} href={`/api/file/${kind}/${id}/${(i - 1) / 2}`} target="_blank" rel="noopener" className="break-all underline">
        {label(part)}
      </a>
    ) : (
      part
    ),
  )
}

/** The file's own name, without the random part storage adds before the extension. */
function label(url: string): string {
  const last = url.split('/').pop() ?? url
  let name = last
  try {
    name = decodeURIComponent(last)
  } catch {}
  return name.replace(/-[A-Za-z0-9]{20,}(?=\.[a-z0-9]+$)/i, '')
}
