import { it, expect } from 'vitest'
import { building, levels, expand } from '@/lib/building'
import { Building } from '@/lib/schemas'
it('validates floor counts and explicit overrides', () => {
  expect(Building.safeParse({ ...building, towers: [] }).success).toBe(false)
  expect(levels.A).toHaveLength(37)
  expect(levels.B[13].layoutId).toBe('office-4plus-vip')
  expect(
    expand({
      tower: 'B',
      ranges: [{ from: -2, to: 34, layoutId: 'office-4plus-vip' }],
      floors: [{ level: 5, layoutId: 'lobby-retail' }],
    })[7].layoutId,
  ).toBe('lobby-retail')
})
