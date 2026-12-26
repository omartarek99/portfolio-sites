import { describe, expect, it } from 'vitest'
import en from '@/i18n/messages/en/marketing.json'
import { findPlan, PRICING } from '@/lib/pricing'

describe('pricing', () => {
  it('has a name and a description for every package', () => {
    for (const { key: group, plans } of PRICING)
      for (const { key } of plans) {
        const copy = (en.pricing[group].plans as Record<string, { name: string; body: string }>)[key]
        expect(copy.name && copy.body).toBeTruthy()
      }
  })

  it('reads a package from the address and refuses anything else', () => {
    expect(findPlan('maintenance.basic')).toEqual({ group: 'maintenance', plan: 'basic' })
    for (const bad of [undefined, '', 'websites', 'websites.basic', 'x.simple', 'websites.__proto__'])
      expect(findPlan(bad)).toBeNull()
  })
})
