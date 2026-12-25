import { Desert } from './Desert'

/** Big display type: slanted uppercase Anton (Almarai in Arabic), with the theme's title gradient. */
export const display =
  'vz-title from-(--vz-title-start) to-(--vz-title-end) bg-linear-to-b bg-clip-text text-transparent'

/** The purple desert behind the hero and the closing scene, with film grain (and a vignette in dark mode). */
export function Mesh() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="vz-mesh">
        <Desert />
      </div>
      <div className="vz-vignette" />
      <div className="vz-grain" />
    </div>
  )
}
