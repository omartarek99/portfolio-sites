import { describe, it, expect } from 'vitest'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { towers } from '@/lib/building'
import { visits, enterAt } from '@/lib/visits'
import { flight } from '@/components/canvas/camera/flight'
import { buildSkin, envelope, tierAt } from '@/components/canvas/tower/terraces'
import { streetscape } from '@/components/canvas/world/streetscape'

const street = streetscape()

for (const tower of towers) {
  describe(tower.label.en + ' exterior', () => {
    it('keeps the rounded corners and projecting slabs clear of every room entrance', () => {
      const skin = buildSkin(tower)
      const shell = envelope(tower)
      const material = new MeshBasicMaterial({ side: DoubleSide })
      const decks = new Mesh(skin.concrete, material)
      decks.position.set(shell.x, 0, shell.z)
      decks.updateMatrixWorld()
      const forward = new Vector3(0, 0, -1)
      for (const bay of visits[tower.id].filter((r) => !r.podium)) {
        const tier = tierAt(tower, bay.level)
        expect(shell.z + shell.depth / 2).toBeCloseTo(bay.front)
        expect(Math.abs(bay.x - shell.x - tier.shift) + bay.w).toBeLessThan(
          (shell.width + tier.extension) * 0.5 - 2.65,
        )
        const at = new Vector3(bay.x, bay.y + 1.67, bay.front + 8)
        expect(new Raycaster(at, forward, 0, 10).intersectObject(decks)).toHaveLength(0)
        // The trim must not occupy the floor or ceiling of the room.
        const high = new Vector3(bay.x, bay.y + bay.h + 0.2, bay.front - 1.5)
        expect(
          new Raycaster(high, new Vector3(0, -1, 0), 0, bay.h + 0.45).intersectObject(decks),
        ).toHaveLength(0)
      }
      material.dispose()
      skin.glass.dispose()
      skin.concrete.dispose()
    })
    it.each([
      [1440, 900],
      [375, 812],
    ])('clears the street on the %i by %i approach', (w, h) => {
      const path = flight(tower.id, w, h)
      let margin = Infinity
      for (let i = 0; i <= 150; i++) {
        const [x, y, z] = path((enterAt(0) * i) / 150)
        for (const [px, py, pz, scale] of street.palms) {
          const horizontal = Math.hypot(px - x, pz - z)
          const toFronds = Math.hypot(horizontal, py - y) - 3.4 * scale
          margin = Math.min(margin, horizontal - 0.3, toFronds)
        }
        for (const [cx, , cz] of street.cars) {
          if (Math.hypot(cx - x, cz - z) < 2.8) expect(y).toBeGreaterThan(2)
        }
      }
      expect(margin).toBeGreaterThan(0.6)
    })
  })
}
