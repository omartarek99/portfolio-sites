/** The gallery animations a day of photos can be shown in. */
export type ShowStyle = 'collage' | 'fan' | 'spin' | 'wheel';
export interface ShowPhoto {
  id: string;
  url: string;
  caption: string;
}

/** Fewest photos each animation needs to look right. */
export const MIN_PHOTOS: Record<ShowStyle, number> = { collage: 1, fan: 2, spin: 3, wheel: 3 };
export const STYLES = Object.keys(MIN_PHOTOS) as ShowStyle[];

// One photo fills the slip, a few share it, many become a mosaic around a hero print.
export const collage = (n: number) =>
  n === 1
    ? 'collage grid grid-cols-1'
    : n === 2
      ? 'collage grid grid-cols-2'
      : n === 3
        ? 'collage collage-3 grid grid-cols-2'
        : 'collage collage-many grid grid-cols-3';
