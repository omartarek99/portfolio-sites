import { z } from 'zod'

const text = z.string().min(1)
const label = z.object({ en: text, ar: text })
const tower = z.enum(['A', 'B'])
const point = z.tuple([z.number(), z.number()])
const xyz = z.tuple([z.number(), z.number(), z.number()])
const pos = z.number().positive()
const level = z.int()
const category = z.enum([
  'office',
  'serviced',
  'coworking',
  'meeting',
  'cafe',
  'retail',
  'core',
  'service',
])
const buildingTower = z.object({
  id: tower,
  label,
  position: xyz,
  rotationY: z.number(),
  aboveGroundFloors: z.int().positive(),
  basementLevels: z.int().min(0),
  floorToFloor: pos,
  groundFloorHeight: pos,
  taper: z.number().min(0).max(0.3),
  footprint: z.object({
    shape: z.literal('roundedRect'),
    width: pos.min(26),
    depth: pos.min(26),
    cornerRadius: pos,
  }),
  crown: z.object({ type: text, height: pos }),
})
const itinerary = z
  .array(
    z.object({
      level,
      space: z.enum([
        'lobby-main',
        'office-vip',
        'business-lounge',
        'boardroom',
        'cafe-planb',
        'cafe-212',
        'retail-unit',
        'office-standard',
      ]),
    }),
  )
  .nonempty()
export type Space = z.infer<typeof itinerary>[number]['space']
export const Building = z.object({
  name: label,
  verified: z.boolean(),
  units: z.literal('meters'),
  location: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    district: text,
  }),
  towers: z
    .array(buildingTower)
    .length(2)
    .refine((a) => a.length === 2 && a[0].id !== a[1].id),
  calibration: xyz,
  elevators: z.int().positive(),
  westernDigits: z.boolean(),
  journey: z.object({ A: itinerary, B: itinerary }),
  podium: z.object({
    levels: z.int().positive(),
    connectsTowers: z.boolean(),
    footprint: z.object({ width: pos, depth: pos }),
  }),
})
export const Types = z.record(
  text,
  z.object({
    name: label,
    category,
    categoryName: label,
    color: z.string().regex(/^#[0-9a-f]{6}$/i),
    icon: text,
    capacity: z.int().nonnegative(),
    furnitureSet: text,
    areaRange: z.tuple([pos, pos]).refine(([a, b]) => b >= a),
    description: label,
  }),
)
export const Kit = z.object({
  items: z.record(
    text,
    z.object({
      footprint: z.tuple([pos, pos]),
      height: pos,
      model: text.nullable(),
      instanced: z.boolean(),
    }),
  ),
  sets: z.record(
    text,
    z
      .array(
        z.object({
          itemId: text,
          rule: z.enum(['grid', 'corner', 'left', 'right', 'windowBar', 'front']),
          rows: z.int().positive(),
          cols: z.int().positive(),
        }),
      )
      .nonempty(),
  ),
})
export const Layouts = z.record(
  text,
  z.object({
    label,
    category,
    sides: z.array(z.array(z.object({ typeId: text, weight: pos })).nonempty()).length(4),
    prayer: z.boolean(),
  }),
)
export const Tenant = z.array(
  z
    .object({
      id: text,
      name: text,
      ar: text,
      kind: text,
      tower,
      floors: z.array(level),
      layouts: z.array(text),
      externalUrl: z.url().startsWith('https://').optional(),
      access: label.optional(),
      lastVerified: z.iso.date(),
    })
    .refine((t) => t.floors.length === t.layouts.length),
)
export const Notes = z.array(
  z.object({
    id: text,
    text: label,
    scope: z.object({
      tower: z.union([tower, z.literal('*')]),
      floors: z.union([z.literal('*'), z.array(level)]),
    }),
    sentiment: z.enum(['positive', 'mixed']),
    anchor: text,
    lastReviewed: z.iso.date(),
  }),
)
export const RoomData = z.object({
  id: text,
  typeId: text,
  name: label,
  polygon: z.array(point).min(3),
  doors: z
    .array(z.object({ wallIndex: z.int().nonnegative(), t: z.number().min(0).max(1), width: pos }))
    .nonempty(),
  glazedWalls: z.array(z.int().nonnegative()),
  capacity: z.int().nonnegative(),
  area_m2: pos,
  furnitureSet: text,
  tenantId: text.optional(),
  description: label,
  access: z.enum(['public', 'members', 'staff', 'private', 'day', 'always']),
  camera: z.object({ position: xyz, target: xyz }).optional(),
  highlights: z.array(label).optional(),
  notesIds: z.array(text).optional(),
})
const floor = z.object({
  level,
  layoutId: text,
  id: text.optional(),
  label: label.optional(),
  model: text.nullish(),
  plan: text.nullish(),
  rooms: z.array(RoomData).optional(),
  tenantId: text.optional(),
})
export const Schedule = z.object({
  tower,
  ranges: z.array(z.object({ from: level, to: level, layoutId: text }).refine((r) => r.from <= r.to)),
  floors: z.array(floor),
})
export const Dictionary = z.record(text, z.union([text, z.boolean()]))
export type Tower = z.infer<typeof tower>
export type Config = z.infer<typeof buildingTower>
export type Label = z.infer<typeof label>
export type Room = z.infer<typeof RoomData>
export type Point = z.infer<typeof point>
export type Category = z.infer<typeof category>
export type Level = z.infer<typeof floor> & {
  tower: Tower
  label: Label
  id: string
  category: Category
}
