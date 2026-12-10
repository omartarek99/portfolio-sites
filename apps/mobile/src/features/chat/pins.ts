/**
 * Geometry of pinned feedback. Coordinates:
 *  - "view"   = the viewer's box (what the gestures report), origin top-left, always LTR.
 *  - "rect"   = where the image is drawn inside the view at zoom 1 (contain-fit).
 *  - zoom     = `scale` about the view's centre, then translated by (tx, ty):   screen = c + t + scale·(p − c)
 *  - a pin    = fractions (0–1) of the image, so it survives resizes, zoom and different screen sizes.
 * Functions the gesture worklets call are marked 'worklet'.
 */
import type { Pin } from '@vizo/shared';

export interface Size {
  w: number;
  h: number;
}
export interface Rect extends Size {
  x: number;
  y: number;
}
export interface Point {
  x: number;
  y: number;
}

export const MAX_ZOOM = 5;
/** How far outside the image (as a fraction of it) a tap still counts — forgiving at the edges, ignores the letterbox. */
const EDGE = 0.03;

export function clamp(v: number, lo: number, hi: number) {
  'worklet';
  return Math.min(hi, Math.max(lo, v));
}

/** Contain-fit of an image of natural size `nat` in `view`. */
export function fitRect(view: Size, nat: Size): Rect {
  if (!view.w || !view.h || !nat.w || !nat.h) return { x: 0, y: 0, w: view.w, h: view.h };
  const k = Math.min(view.w / nat.w, view.h / nat.h);
  const w = nat.w * k;
  const h = nat.h * k;
  return { x: (view.w - w) / 2, y: (view.h - h) / 2, w, h };
}

/** Keep the zoomed image covering the view: |t| ≤ half of the overflow. */
export function clampPan(t: number, scale: number, viewDim: number, rectDim: number) {
  'worklet';
  const m = Math.max(0, (rectDim * scale - viewDim) / 2);
  return Math.min(m, Math.max(-m, t));
}

/** A tap in the view → fractions of the image; null when it landed on the letterbox (beyond the edge tolerance). */
export function tapToPin(p: Point, view: Size, rect: Rect, scale: number, tx: number, ty: number): Point | null {
  if (!rect.w || !rect.h || scale <= 0) return null;
  const cx = view.w / 2;
  const cy = view.h / 2;
  const fx = ((p.x - cx - tx) / scale + cx - rect.x) / rect.w;
  const fy = ((p.y - cy - ty) / scale + cy - rect.y) / rect.h;
  if (fx < -EDGE || fx > 1 + EDGE || fy < -EDGE || fy > 1 + EDGE) return null;
  const r = (v: number) => Math.round(clamp(v, 0, 1) * 1e4) / 1e4;
  return { x: r(fx), y: r(fy) };
}

/** Where a pin is on screen right now (inverse of tapToPin). Also used on the UI thread for the markers. */
export function pinToScreen(f: Point, view: Size, rect: Rect, scale: number, tx: number, ty: number): Point {
  'worklet';
  const cx = view.w / 2;
  const cy = view.h / 2;
  return { x: cx + tx + scale * (rect.x + f.x * rect.w - cx), y: cy + ty + scale * (rect.y + f.y * rect.h - cy) };
}

/** Next number for a new pin on `fileId`: one past the highest ever used (gaps are never reused, so "pin 3" stays pin 3). */
export const nextPinNumber = (pins: { pin?: Pin }[], fileId: string) =>
  pins.reduce((n, m) => (m.pin?.fileId === fileId ? Math.max(n, m.pin.n) : n), 0) + 1;

/** The comments of one file in reading order: images by pin number, video by time, documents by page. */
export function orderPinned<T extends { pin?: Pin }>(items: T[], fileId: string): T[] {
  const key = (p: Pin) => (p.t !== undefined ? p.t : p.page !== undefined ? p.page : p.n);
  return items
    .filter((m) => m.pin?.fileId === fileId)
    .sort((a, b) => key(a.pin!) - key(b.pin!) || a.pin!.n - b.pin!.n);
}
