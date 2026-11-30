/**
 * Helpers for exercising blocks in tests and in the /dev/blocks gallery.
 * Isomorphic, components-free.
 */
import { isRecord } from '@/lib/utils'
import type { AnyBlockManifest } from './types'

/**
 * The smallest content a block accepts: every optional field removed and every
 * list emptied, as far as the block's schema allows. Blocks must render this
 * without throwing (SPEC §7: "works with empty optional fields").
 */
export function minimalContent(manifest: AnyBlockManifest): Record<string, unknown> {
  let content: Record<string, unknown> = structuredClone(manifest.defaultContent)
  const valid = (candidate: Record<string, unknown>) => manifest.schema.safeParse(candidate).success

  for (const key of Object.keys(content)) {
    const without = { ...content }
    delete without[key]
    if (valid(without)) {
      content = without
      continue
    }
    const value = content[key]
    if (Array.isArray(value) && value.length > 0) {
      const emptied = { ...content, [key]: [] }
      if (valid(emptied)) {
        content = emptied
        continue
      }
      const single = { ...content, [key]: value.slice(0, 1) }
      if (valid(single)) content = single
    } else if (isRecord(value)) {
      // One level down: drop optional keys of nested objects.
      let nested = { ...value }
      for (const nestedKey of Object.keys(nested)) {
        const trimmed = { ...nested }
        delete trimmed[nestedKey]
        if (valid({ ...content, [key]: trimmed })) nested = trimmed
      }
      content = { ...content, [key]: nested }
    }
  }
  return content
}
