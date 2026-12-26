import Image from 'next/image'

/** How a card shows several pieces of work at once: one large, four in a grid, or three tall phone screens. */
export type Cover = { layout: 'one' | 'grid' | 'columns'; pictures: string[]; from?: 'top' | 'left' }

const LAYOUTS = {
  one: { box: '', sizes: '(min-width: 1152px) 645px, (min-width: 768px) 58vw, 82vw' },
  grid: { box: 'grid-cols-2 grid-rows-2', sizes: '(min-width: 1152px) 322px, (min-width: 768px) 29vw, 41vw' },
  columns: { box: 'grid-cols-3', sizes: '(min-width: 1152px) 215px, (min-width: 768px) 20vw, 28vw' },
} as const

/** The picture area of a carousel card. `ready` loads the pictures; until then the browser may put them off. */
export function WorkCover({ cover, ready }: { cover: Cover; ready: boolean }) {
  const { box, sizes } = LAYOUTS[cover.layout]
  return (
    <span className={`bg-fg/10 grid aspect-[16/10] w-full gap-0.5 transition duration-500 group-hover:scale-[1.03] ${box}`}>
      {cover.pictures.map((src) => (
        <span key={src} className="relative block overflow-hidden">
          <Image
            src={src}
            alt=""
            fill
            sizes={sizes}
            quality={75}
            draggable={false}
            loading={ready ? 'eager' : 'lazy'}
            className={`object-cover ${cover.from === 'left' ? 'object-left' : 'object-top'}`}
          />
        </span>
      ))}
    </span>
  )
}
