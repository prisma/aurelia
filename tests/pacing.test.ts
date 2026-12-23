import { expect, test } from 'bun:test'
import { Pacing } from '../src/client/pacing'

test('frame rate uses elapsed time, including stalls, and reports the slow tail', () => {
  const clock = new Pacing()
  expect(clock.recent()).toBeUndefined()
  clock.frame(0)
  expect(clock.recent()).toBeUndefined()
  for (let i = 1; i <= 40; i++) clock.frame(i * 20)
  for (let i = 1; i <= 4; i++) clock.frame(800 + i * 50)
  expect(clock.recent()).toEqual({ fps: 44, p95: 50 })
  clock.reset()
  clock.frame(65000)
  expect(clock.recent()).toBeUndefined()
})

test('the last two seconds replace slow frames even after the timing buffer wraps', () => {
  const clock = new Pacing()
  for (let i = 0; i <= 70; i++) clock.frame(i * 100)
  for (let i = 1; i <= 720; i++) clock.frame(7000 + i * (1000 / 120))
  const sample = clock.recent()!
  expect(sample.fps).toBeCloseTo(120, 3)
  expect(sample.p95).toBeCloseTo(1000 / 120, 3)
})
