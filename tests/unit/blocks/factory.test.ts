import { describe, expect, it } from 'vitest'
import {
  createSection,
  newId,
  refreshIds,
} from '@/blocks/factory'
import { blockManifests } from '@/blocks/manifests'
import { checkSection } from '@/blocks/validate'
import { idSchema } from '@/schemas/fields'
import { GLOBAL_BLOCK_TYPES, type BlockType } from '@/schemas/site'

/** Every id found anywhere in a value. */
function collectIds(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) collectIds(item, out)
  } else if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (key === 'id' && typeof child === 'string') out.push(child)
      else collectIds(child, out)
    }
  }
  return out
}

describe('newId', () => {
  it('produces ids the schema accepts', () => {
    for (let i = 0; i < 20; i++) {
      expect(idSchema.safeParse(newId()).success).toBe(true)
      expect(idSchema.safeParse(newId('s')).success).toBe(true)
    }
  })

  it('prefixes when asked', () => {
    expect(newId('s')).toMatch(/^s_[0-9a-zA-Z]{10}$/)
    expect(newId()).toMatch(/^[0-9a-zA-Z]{10}$/)
  })

  it('is unique across many calls', () => {
    const ids = new Set(Array.from({ length: 500 }, () => newId()))
    expect(ids.size).toBe(500)
  })
})

describe('refreshIds', () => {
  it('replaces every id in a tree and leaves everything else alone', () => {
    const before = {
      id: 'old-root',
      heading: { en: 'Keep me' },
      items: [
        { id: 'old-1', title: { en: 'One' } },
        { id: 'old-2', nested: { id: 'old-3' } },
      ],
      count: 3,
      flag: false,
      nothing: null,
    }
    const after = refreshIds(structuredClone(before))

    expect(after.heading).toEqual({ en: 'Keep me' })
    expect(after.count).toBe(3)
    expect(after.flag).toBe(false)
    expect(after.nothing).toBeNull()

    const oldIds = collectIds(before)
    const newIds = collectIds(after)
    expect(newIds).toHaveLength(oldIds.length)
    expect(newIds.some((id) => oldIds.includes(id))).toBe(false)
    expect(new Set(newIds).size).toBe(newIds.length)
  })

  it('does not mutate the input', () => {
    const before = { id: 'keep', items: [{ id: 'keep-1' }] }
    const snapshot = structuredClone(before)
    refreshIds(before)
    expect(before).toEqual(snapshot)
  })

  it('leaves a non-string id alone', () => {
    expect(refreshIds({ id: 7 })).toEqual({ id: 7 })
  })

  it('passes primitives through', () => {
    expect(refreshIds('x')).toBe('x')
    expect(refreshIds(1)).toBe(1)
    expect(refreshIds(null)).toBeNull()
  })
})

describe('createSection', () => {
  it('uses the block default variant and example content', () => {
    const section = createSection('hero')
    expect(section.blockType).toBe('hero')
    expect(section.variant).toBe(blockManifests.hero.variants[0].id)
    expect(section.id).toMatch(/^s_/)
    expect(checkSection(section)).toBeNull()
  })

  it('accepts a known variant and falls back to the default for an unknown one', () => {
    const variants = blockManifests.hero.variants
    const last = variants[variants.length - 1].id
    expect(createSection('hero', last).variant).toBe(last)
    expect(createSection('hero', 'nope').variant).toBe(variants[0].id)
  })

  it('gives each section a fresh id, and fresh ids to any list items in its content', () => {
    for (const blockType of Object.keys(blockManifests) as BlockType[]) {
      const a = createSection(blockType)
      const b = createSection(blockType)
      expect(a.id, blockType).not.toBe(b.id)
      const aIds = collectIds(a.content)
      const bIds = collectIds(b.content)
      // Blocks whose example content has no list items yet contribute nothing here.
      expect(
        aIds.some((id) => bIds.includes(id)),
        blockType,
      ).toBe(false)
    }
  })

  it('does not share content with the manifest default', () => {
    const section = createSection('hero')
    expect(section.content).not.toBe(blockManifests.hero.defaultContent)
    section.content.heading = { en: 'Changed' }
    expect((blockManifests.hero.defaultContent as Record<string, unknown>).heading).not.toEqual({
      en: 'Changed',
    })
  })

  it('gives global blocks no entrance animation and page blocks a fade', () => {
    for (const blockType of GLOBAL_BLOCK_TYPES) {
      expect(createSection(blockType).animation).toEqual({ entrance: 'none' })
    }
    expect(createSection('hero').animation).toEqual({ entrance: 'fade' })
  })

  it('applies overrides last', () => {
    const section = createSection('hero', undefined, { id: 'fixed', anchor: 'top' })
    expect(section.id).toBe('fixed')
    expect(section.anchor).toBe('top')
  })

  it('creates a valid section for every block type in the library', () => {
    for (const blockType of Object.keys(blockManifests) as BlockType[]) {
      const section = createSection(blockType)
      expect(checkSection(section), `${blockType}: ${checkSection(section)?.message}`).toBeNull()
    }
  })
})
