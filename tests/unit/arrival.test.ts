import { afterEach, expect, it, vi } from 'vitest'
import { arrive } from '@/lib/arrival'

afterEach(() => vi.unstubAllGlobals())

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
