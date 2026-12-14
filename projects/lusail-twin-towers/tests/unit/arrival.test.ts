import { afterEach, expect, it, vi } from 'vitest'
import { arrive, playbackClock, streetPace } from '@/lib/arrival'

afterEach(() => vi.unstubAllGlobals())

it.each([4, 6])(
  'gives the street extra time and preserves interior timing on a %i-stop tour',
  (rooms) => {
    for (const linear of [true, false]) {
      const end = linear ? 1 : 0.51 / rooms
      const seconds = linear ? rooms * 11.5 : 4.45
      const original = playbackClock(0, end, seconds, linear, 0)
      const flight = playbackClock(0, end, seconds, linear, rooms)
      expect(flight.duration).toBeCloseTo(seconds + 4.25)
      expect(flight.at(2) * rooms).toBeGreaterThan(0.06)
      expect(flight.at(4) * rooms).toBeLessThan(0.21)
      for (let t = 0; t < seconds; t += 0.1) {
        if (original.at(t) * rooms >= 0.3) expect(flight.at(t + 4.25)).toBeCloseTo(original.at(t), 9)
      }
      expect(flight.at(flight.duration)).toBe(end)
    }
    const resume = playbackClock(0.15 / rooms, 1, (rooms - 0.15) * 11.5, true, rooms)
    expect(resume.duration).toBeCloseTo((rooms - 0.15) * 11.5 + 2.125)
    expect(streetPace(0.15)).toBeGreaterThan(15)
    expect(streetPace(0.3)).toBe(0)
    expect(streetPace(1.15)).toBe(0)
  },
)

it('keeps autoplay linear and stops at its destination', () => {
  let tick: FrameRequestCallback
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => {
    tick = next
    return 1
  })
  const move = vi.fn()
  arrive(0.25, 0.75, 4, move, 'linear')
  tick!(100)
  tick!(1100)
  tick!(4200)
  expect(move.mock.calls).toEqual([[0.25], [0.375], [0.75]])
})

it('reaches the lobby in the same time even with long gaps between rendered frames', () => {
  let tick: FrameRequestCallback
  const request = vi.fn((next: FrameRequestCallback) => {
    tick = next
    return 1
  })
  vi.stubGlobal('requestAnimationFrame', request)
  const move = vi.fn()
  const destination = 0.51 / 4
  arrive(0, destination, 2.65, move)
  for (const ms of [100, 810, 1425]) tick!(ms)
  expect(move.mock.lastCall?.[0]).toBeCloseTo(destination * 0.5)
  tick!(2190)
  tick!(2750)
  expect(move).toHaveBeenLastCalledWith(destination)
  expect(request).toHaveBeenCalledTimes(5)
})

it('gives control back to a manual scroll without scheduling another frame', () => {
  let tick: FrameRequestCallback
  const request = vi.fn((next: FrameRequestCallback) => {
    tick = next
    return 7
  })
  const cancel = vi.fn()
  vi.stubGlobal('requestAnimationFrame', request)
  vi.stubGlobal('cancelAnimationFrame', cancel)
  const move = vi.fn()
  const trip = arrive(0.00035, 0.51 / 4, 2.65, move)
  tick!(0)
  trip.kill()
  tick!(3000)
  expect(cancel).toHaveBeenCalledWith(7)
  expect(move).toHaveBeenCalledExactlyOnceWith(0.00035)
  expect(request).toHaveBeenCalledTimes(2)
})
