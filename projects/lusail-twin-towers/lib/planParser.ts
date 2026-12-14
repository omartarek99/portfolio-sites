import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js'
import type { Point, Room } from './schemas'
import { area } from './procedural/polygon'
export function overridePolygons(xml: string, rooms: Room[]) {
  const paths = new SVGLoader().parse(xml).paths
  return rooms.map((r) => {
    const path = paths.find((p) => (p.userData?.node as Element | undefined)?.id === 'room:' + r.id)
    if (!path) return r
    const points = path.subPaths[0].getPoints().map((p) => [p.x, p.y] as Point)
    if (points.length > 3 && points[0].every((n, i) => n === points.at(-1)![i])) points.pop()
    if (points.length < 3 || area(points) < 1) throw Error('Invalid polygon ' + r.id)
    return {
      ...r,
      polygon: points,
      area_m2: Math.round(area(points) * 10) / 10,
      doors: r.doors.map((d) => ({ ...d, wallIndex: d.wallIndex % points.length })),
    }
  })
}
