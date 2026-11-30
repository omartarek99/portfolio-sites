/**
 * Creating sections, pages and ids. Isomorphic, components-free.
 */
import { customAlphabet } from 'nanoid'
import { GLOBAL_BLOCK_TYPES, type BlockType, type Section } from '@/schemas/site'
import { blockManifests } from './manifests'

const alphabet = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
const generate = customAlphabet(alphabet, 10)

/** A new unique id for sections, pages, list items and nav items. */
export function newId(prefix?: string): string {
  return prefix ? `${prefix}_${generate()}` : generate()
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

/** Give every `{ id: string }` object in a content tree a fresh id (for duplicates). */
export function refreshIds<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => refreshIds(item)) as T
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      out[key] = key === 'id' && typeof child === 'string' ? newId() : refreshIds(child)
    }
    return out as T
  }
  return value
}

/** A new section of a block type with the block's default (example) content. */
export function createSection(blockType: BlockType, variant?: string, overrides: Partial<Section> = {}): Section {
  const manifest = blockManifests[blockType]
  return {
    // Only generate what the caller did not provide: deterministic callers
    // (starter content, tests, prerendered pages) must not touch randomness.
    id: overrides.id ?? newId('s'),
    blockType,
    variant: variant && manifest.variants.some((v) => v.id === variant) ? variant : manifest.variants[0].id,
    content: overrides.content ?? refreshIds(clone(manifest.defaultContent)),
    style: {},
    animation: { entrance: GLOBAL_BLOCK_TYPES.includes(blockType) ? 'none' : 'fade' },
    responsive: {},
    ...overrides,
  }
}
