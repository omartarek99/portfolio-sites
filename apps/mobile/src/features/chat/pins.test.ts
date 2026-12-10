import type { Pin } from '@vizo/shared';
import { clampPan, fitRect, nextPinNumber, orderPinned, pinToScreen, tapToPin } from './pins';

const view = { w: 400, h: 600 };
const nat = { w: 1000, h: 500 }; // landscape image in a portrait view → letterboxed top and bottom
const rect = fitRect(view, nat); // 400×200, centred: y = 200

describe('pin geometry', () => {
  it('fits the image inside the view (contain)', () => {
    expect(rect).toEqual({ x: 0, y: 200, w: 400, h: 200 });
    expect(fitRect(view, { w: 0, h: 0 })).toEqual({ x: 0, y: 0, w: 400, h: 600 });
  });

  it('turns a tap into fractions of the image and rounds to 4 places', () => {
    expect(tapToPin({ x: 200, y: 300 }, view, rect, 1, 0, 0)).toEqual({ x: 0.5, y: 0.5 });
    expect(tapToPin({ x: 100, y: 250 }, view, rect, 1, 0, 0)).toEqual({ x: 0.25, y: 0.25 });
    expect(tapToPin({ x: 133, y: 233 }, view, rect, 1, 0, 0)).toEqual({ x: 0.3325, y: 0.165 });
  });

  it('clamps taps just outside the edge and ignores the letterbox', () => {
    expect(tapToPin({ x: 404, y: 300 }, view, rect, 1, 0, 0)).toEqual({ x: 1, y: 0.5 }); // 4 px over: snaps to the edge
    expect(tapToPin({ x: 200, y: 100 }, view, rect, 1, 0, 0)).toBeNull(); // black bar above the image
    expect(tapToPin({ x: 200, y: 300 }, view, rect, 0, 0, 0)).toBeNull();
  });

  it('accounts for zoom and pan: tapToPin and pinToScreen are inverses', () => {
    const scale = 2.5;
    const tx = -120;
    const ty = 40;
    for (const f of [{ x: 0.1, y: 0.9 }, { x: 0.5, y: 0.5 }, { x: 0.8, y: 0.2 }]) {
      const s = pinToScreen(f, view, rect, scale, tx, ty);
      const back = tapToPin(s, view, rect, scale, tx, ty)!;
      expect(back.x).toBeCloseTo(f.x, 3);
      expect(back.y).toBeCloseTo(f.y, 3);
    }
    // zoom 2 about the centre: the image centre stays put
    expect(pinToScreen({ x: 0.5, y: 0.5 }, view, rect, 2, 0, 0)).toEqual({ x: 200, y: 300 });
  });

  it('keeps the zoomed image covering the view', () => {
    expect(clampPan(500, 2, 400, 400)).toBe(200); // (400·2 − 400) / 2
    expect(clampPan(-500, 2, 400, 400)).toBe(-200);
    expect(clampPan(50, 1, 400, 400)).toBe(0); // nothing to pan at zoom 1
    expect(clampPan(50, 2, 600, 200)).toBe(0); // 200·2 = 400 < 600 → letterboxed, no panning
  });
});

describe('pin numbering and order', () => {
  const m = (pin?: Pin) => ({ pin });
  const p = (n: number, extra: Partial<Pin> = {}): Pin => ({ fileId: 'f1', n, ...extra });

  it('numbers one past the highest used for THAT file, never reusing gaps', () => {
    expect(nextPinNumber([], 'f1')).toBe(1);
    expect(nextPinNumber([m(p(1)), m(p(4)), m({ fileId: 'f2', n: 9 }), m()], 'f1')).toBe(5);
  });

  it('orders images by number, video by time and documents by page; other files are dropped', () => {
    const img = [m(p(3)), m(p(1)), m({ fileId: 'f2', n: 1 }), m(p(2))];
    expect(orderPinned(img, 'f1').map((x) => x.pin!.n)).toEqual([1, 2, 3]);
    const vid = [m(p(1, { t: 42 })), m(p(2, { t: 5.5 })), m(p(3, { t: 42 }))];
    expect(orderPinned(vid, 'f1').map((x) => x.pin!.n)).toEqual([2, 1, 3]);
    const doc = [m(p(1, { page: 7 })), m(p(2, { page: 2 }))];
    expect(orderPinned(doc, 'f1').map((x) => x.pin!.page)).toEqual([2, 7]);
  });
});
