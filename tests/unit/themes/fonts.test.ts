import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  FONT_FAMILIES,
  fontCssHref,
  fontFiles,
  fontStack,
  isKnownFont,
  themeFontHrefs,
} from '@/themes/fonts'
import manifest from '@/themes/font-manifest.json'

/** A known-good set of theme fonts: Latin and Arabic heading and body. */
const THEME_FONTS = {
  heading: { family: 'Space Grotesk' },
  body: { family: 'Inter' },
  arabicHeading: { family: 'Readex Pro' },
  arabicBody: { family: 'IBM Plex Sans Arabic' },
}

describe('font registry', () => {
  it('has unique ids and families', () => {
    const ids = FONT_FAMILIES.map((font) => font.id)
    const families = FONT_FAMILIES.map((font) => font.family.toLowerCase())
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(families).size).toBe(families.length)
  })

  it('registers every font named in docs/TEMPLATES.md', () => {
    const catalog = readFileSync(path.resolve('docs/TEMPLATES.md'), 'utf8')
    const named = catalog
      .split('\n')
      .filter((line) => line.includes('Fonts:'))
      .flatMap((line) => [...line.matchAll(/\*\*([^*]+)\*\*/g)].map((match) => match[1].trim()))
    expect(named.length).toBeGreaterThan(20)
    for (const family of new Set(named)) {
      expect(isKnownFont(family), family).toBe(true)
    }
  })
})

describe('self-hosted files', () => {
  it('has a stylesheet and manifest entry for every family', () => {
    for (const font of FONT_FAMILIES) {
      const css = path.resolve(`public/fonts/${font.id}.css`)
      expect(existsSync(css), `${font.id}.css`).toBe(true)
      expect(fontCssHref(font.family)).toBe(`/fonts/${font.id}.css`)
      const files = fontFiles(font.id)
      expect(files.length, `${font.id} manifest entry`).toBeGreaterThan(0)
      for (const file of files) {
        expect(['latin', 'latin-ext', 'arabic'], `${font.id} subset`).toContain(file.subset)
        expect(existsSync(path.resolve(`public${file.url}`)), file.url).toBe(true)
        expect(readFileSync(css, 'utf8')).toContain(file.url)
      }
    }
  })

  it('covers the Arabic subset for every Arabic family', () => {
    for (const font of FONT_FAMILIES.filter((f) => f.script !== 'latin')) {
      expect(
        fontFiles(font.id).some((file) => file.subset === 'arabic'),
        font.id,
      ).toBe(true)
    }
  })

  it('has no manifest entries for unregistered families', () => {
    const ids = new Set(FONT_FAMILIES.map((font) => font.id))
    for (const id of Object.keys(manifest)) expect(ids.has(id), id).toBe(true)
  })
})

describe('stacks and hrefs', () => {
  it('quotes the family and appends a generic fallback', () => {
    expect(fontStack({ family: 'Space Grotesk' })).toContain('"Space Grotesk"')
    expect(fontStack({ family: 'Playfair Display' })).toContain('serif')
    expect(fontStack({ family: 'Cairo' }, { family: 'Inter' })).toContain('"Inter"')
  })

  it('loads the Latin fonts too on Arabic pages', () => {
    const hrefs = themeFontHrefs({ fonts: THEME_FONTS }, 'ar')
    expect(hrefs).toContain(fontCssHref(THEME_FONTS.arabicHeading.family))
    expect(hrefs).toContain(fontCssHref(THEME_FONTS.heading.family))
    expect(new Set(hrefs).size).toBe(hrefs.length)
  })
})
