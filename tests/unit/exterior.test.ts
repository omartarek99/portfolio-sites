import { describe, it, expect } from 'vitest'
import { DoubleSide, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { height, towers } from '@/lib/building'
import { visits, enterAt } from '@/lib/visits'
import { flight } from '@/components/canvas/camera/flight'
import { buildSkin, envelope, tierAt } from '@/components/canvas/tower/terraces'
import { streetscape } from '@/components/canvas/world/streetscape'

import { drive, traffic } from '@/components/canvas/world/traffic'
import { promenade, stride } from '@/components/canvas/world/pedestrians'

const street = streetscape()

describe('traffic and pedestrians', () => {
  it('moves at lane speed and leaves parked cars in place', () => {
    const cars = traffic(street)
    const moving = cars.filter((c) => c.path)
    expect(moving.length).toBeGreaterThan(0)
    for (const car of cars) {
      drive(car, 0)
      const before = car.pos.clone()
      const angle = drive(car, 0.1)
      expect(car.pos.distanceTo(before)).toBeCloseTo(0.1 * car.speed, 2)
      expect(angle > 0).toBe(!!car.path)
    }
    for (const path of new Set(moving.map((c) => c.path!))) {
      const onLane = moving.filter((c) => c.path === path)
      const length = path.getLength()
      const spacing = onLane.map((c) => c.offset % length).sort((a, b) => a - b)
      spacing.push(spacing[0] + length)
      for (let i = 1; i < spacing.length; i++) expect(spacing[i] - spacing[i - 1]).toBeGreaterThan(6)
    }
  })
  it('plants each foot during support and raises it on the return stride', () => {
    expect(promenade().some((person) => person.speed > 0)).toBe(true)
    for (const u of [0, 0.1, 0.25, 0.45, 0.5]) {
      expect(stride(u).lift).toBe(0)
      expect(stride(u).z + 1.212 * u).toBeCloseTo(stride(0).z)
    }
    expect(stride(0.75).lift).toBeGreaterThan(0.1)
    expect(stride(1)).toEqual(stride(0))
  })
})

describe('street-level arrival', () => {
  it.each([
    [1440, 900],
    [1920, 1080],
    [820, 720],
    [672, 610],
    [375, 812],
  ])('looks up at both façades and keeps the red crown in frame at %ix%i', (w, h) => {
    for (const rtl of [false, true]) {
      const [x, y, z, tx, ty, tz, fov, ox, oy] = flight('A', w, h, rtl)(0)
      const camera = new PerspectiveCamera(fov, w / h, 0.05, 2800)
      camera.position.set(x, y, z)
      camera.setViewOffset(w, h, ox * w, oy * h, w, h)
      camera.lookAt(tx, ty, tz)
      camera.updateMatrixWorld()
      expect(y).toBeGreaterThan(1.45)
      expect(y).toBeLessThan(1.85)
      expect(camera.getWorldDirection(new Vector3()).y).toBeGreaterThan(0.2)
      for (const t of towers) {
        const shell = envelope(t)
        const roof = new Vector3(
          shell.x + tierAt(t, 34).shift + shell.width * 0.5,
          height(t) + 6,
          shell.z + shell.depth * 0.5,
        ).project(camera)
        expect(roof.y).toBeGreaterThan(0.39)
        expect(roof.y).toBeLessThan(0.97)
        expect(Math.abs(roof.x)).toBeLessThan(0.9)
      }
      for (const t of towers) {
        const shell = envelope(t)
        const center = new Vector3(shell.x, height(t) * 0.7, shell.z).project(camera)
        expect(Math.abs(center.x)).toBeLessThan(0.9)
        expect(Math.abs(center.y)).toBeLessThan(0.9)
      }
      const b = envelope(towers[1])
      const crown = new Vector3(b.x - b.width / 2, height(towers[1]) + 4.4, b.z + b.depth / 2).project(
        camera,
      )
      expect(crown.y).toBeGreaterThan(0.42)
      expect(crown.y).toBeLessThan(0.92)
    }
  })
})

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
      skin.foliage.dispose()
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
