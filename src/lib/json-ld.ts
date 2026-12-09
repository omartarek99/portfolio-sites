/**
 * Serialise structured data for a `<script type="application/ld+json">` block.
 *
 * "<" is written as the six characters `<`, which JSON readers decode back to "<", so no text
 * in the data can ever contain `</script>` and close the tag early. (The replacement string needs
 * a doubled backslash: written as `'<'` it would be the character "<" again, a silent no-op.)
 */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
