/** Cut text to at most `max` characters at a word boundary, ending in an ellipsis when it was cut. */
export function snippet(text: string, max = 155): string {
  if (text.length <= max) return text
  // Drop the cut-off partial word, then the space before it.
  const head = text.slice(0, max)
  const lastSpace = head.search(/\s\S*$/)
  return `${(lastSpace > 0 ? head.slice(0, lastSpace) : head).trimEnd()}…`
}
