import { expect, test } from 'bun:test'
import { begin, player, advance, issue } from '../src/game/simulation'
import { ranks } from '../src/game/ranks'
import { CORPS, DEPLOYMENT, RADIUS, home, distance } from '../src/game/shared'
import { STRIDE, coordinate } from '../src/game/frames'
import {
  channel,
  crossings,
  shore,
  waterLevel,
  breadth,
  riverSpeed,
  ford,
  fords,
  bridgeRoute,
  span,
} from '../src/game/river'
import { ground, bed, surface } from '../src/world/relief'

test('all four deployments are on dry ground in the enlarged valley and within the binary coordinate range', () => {
  expect(DEPLOYMENT).toBeGreaterThan(280)
  expect(RADIUS).toBeGreaterThan(410)
  for (let n = 2; n <= 5; n++) {
    const b = begin(
      Array.from({ length: n }, (_, i) => player(i)),
      1
    )
    const am = ranks(b)
    for (const f of b.formations) {
      expect(distance(home(f.owner, n, f.kind), f)).toBeLessThan(0.001)
      expect(Math.hypot(f.x, f.z)).toBeLessThan(RADIUS - 50)
      expect(shore(f.x, f.z)).toBeGreaterThan(14)
    }
    expect(am.men.every((m) => shore(m.x, m.z) > 0)).toBe(true)
    for (const m of am.men) {
      const angle = m.id * 0.181
      m.x = Math.cos(angle) * RADIUS
      m.z = Math.sin(angle) * RADIUS
    }
    const wire = am.encode(0)
    expect(
      am.men.every(
        (m) =>
          Math.abs(coordinate(wire, m.id * STRIDE) - m.x) < 0.01 &&
          Math.abs(coordinate(wire, m.id * STRIDE + 2) - m.z) < 0.01
      )
    ).toBe(true)
  }
})

test('both decks stand clear of water with a passable shallow bed between them', () => {
  for (const x of crossings) {
    expect(bed(x, channel(x))).toBeLessThan(waterLevel(x))
    for (let i = -breadth(x); i <= breadth(x); i += 2) {
      const z = channel(x) + i
      expect(ground(x, z)).toBeGreaterThan(waterLevel(x) + 2)
      expect(riverSpeed(x, z)).toBe(1)
      expect(Math.abs(ground(x, z + 0.5) - ground(x, z))).toBeLessThan(0.18)
    }
  }
  for (let x = -390; x < 390; x += 3) {
    const y = ground(x, channel(x))
    expect(waterLevel(x) - y).toBeLessThan(0.7)
    expect(surface(x, channel(x))).toBeGreaterThanOrEqual(waterLevel(x))
  }
  expect(riverSpeed(4, channel(4))).toBe(1)
  expect(riverSpeed(106, channel(106))).toBeCloseTo(0.72)
})

test('the server allows movement through open water with faster travel by bridge', () => {
  const march = (x: number) => {
    const b = begin([player(0), player(1)], 1)
    const f = b.formations[0],
      z = channel(x)
    Object.assign(f, { x, z, angle: 0 })
    issue(b, b.players[0], { type: 'move', ids: [0], x, z: z + 80 })
    const extra = new Set<number>()
    for (let i = 0; i < 30; i++) advance(b, 0.1, extra)
    expect(f.z - z).toBeGreaterThan(CORPS[0].speed * 1.6)
    return f.z - z
  }
  expect(march(crossings[0])).toBeGreaterThan(march(106) * 1.25)
})

test('shallow crossings match the chart and open-water orders stay direct', () => {
  for (const x of fords) {
    expect(ford(x)).toBe(1)
    expect(riverSpeed(x, channel(x))).toBe(1)
    expect(waterLevel(x) - ground(x, channel(x))).toBeLessThan(0.32)
    expect(bridgeRoute({ x, z: channel(x) - 70 }, { x, z: channel(x) + 70 })).toBeUndefined()
  }
  const b = begin([player(0), player(1)], 91)
  const cavalry = b.formations[4]
  issue(b, b.players[0], { type: 'move', ids: [4], x: 88, z: -60 })
  expect(cavalry.crossing?.every((pt) => pt.x === crossings[1])).toBe(true)
  expect(cavalry.crossing?.length).toBe(2)
  issue(b, b.players[0], { type: 'move', ids: [4], x: 0, z: 0 })
  expect(cavalry.crossing).toBeUndefined()
  expect(cavalry.goal).toEqual({ x: 0, z: 0 })
})

test('a diagonal march narrows for the parapet and opens again on the far bank', () => {
  for (const [side, x, kind] of [
    [-1, crossings[0], 3],
    [1, crossings[1], 4],
  ]) {
    const b = begin([player(0), player(1)], 91)
    const f = b.formations[kind],
      z = channel(x)
    Object.assign(f, { x: x - 57, z: z + side * 130, angle: side < 0 ? 0.39 : Math.PI - 0.39 })
    const men = ranks(b).men.filter((m) => m.group.f === f)
    const start = { x: f.x, z: f.z }
    const destination = { x: x + 57, z: z - side * 130 }
    issue(b, b.players[0], { type: 'move', ids: [kind], ...destination })
    expect(f.crossing?.length).toBe(2)
    expect(distance(f, start)).toBe(0)
    const crossed = new Set<number>()
    const idle = new Set<number>()
    let widest = 0
    for (let i = 0; i < 1200 && f.goal; i++) {
      advance(b, 0.1, idle)
      for (const m of men) {
        if (Math.abs(m.z - z) < 34) {
          crossed.add(m.id)
          widest = Math.max(widest, Math.abs(m.x - x))
        }
      }
    }
    expect(widest).toBeLessThan(span - 1.4)
    expect(crossed.size).toBe(CORPS[kind].soldiers)
    expect(distance(f, destination)).toBeLessThan(1.4)
    expect(f.crossing).toBeUndefined()
    expect(f.goal).toBeNull()
    const width = Math.max(
      ...men.map((m) => Math.abs((m.x - f.x) * Math.cos(f.angle) - (m.z - f.z) * Math.sin(f.angle)))
    )
    expect(width).toBeGreaterThan(kind === 4 ? 7.7 : 9.4)
  }
})
