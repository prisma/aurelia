import { expect, test } from 'bun:test'
import { movement } from '../src/client/music'
import { openingSeconds, OPENING } from '../src/game/shared'
import { reviewTime, LOOSE } from '../src/world/flyover'

test('late joins and tab resumes recover the continuing movement and the next downbeat', () => {
  expect(movement(-1)).toEqual({ track: 'advance', offset: 0, next: 'bronze' })
  const order = ['advance', 'bronze', 'embers', 'river', 'advance', 'embers', 'bronze', 'river'] as const
  for (let n = 0; n < 2 * order.length; n++) {
    const start = n * 32
    const now = movement(start)
    const end = movement(start + 31.875)
    expect(now).toEqual({ track: order[n % order.length], offset: 0, next: order[(n + 1) % order.length] })
    expect(end.offset).toBe(31.875)
    expect(end.track).toBe(now.track)
    expect(end.next).toBe(movement(start + 32).track)
  }
})

test('prelude length varies with the number of armies, while the volley stays on the same musical cue', () => {
  for (let count = 2; count <= 5; count++) {
    const lead = (count - 2) * 2
    expect(reviewTime(0, count)).toBe(0 - lead)
    expect(reviewTime(lead, count)).toBe(0)
    expect(reviewTime(lead + LOOSE, count)).toBeCloseTo(LOOSE, 6)
    expect(reviewTime(openingSeconds(count), count)).toBe(OPENING)
  }
})
