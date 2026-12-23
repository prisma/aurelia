import { expect, test } from 'bun:test'
import { ranks } from '../src/game/ranks'
import { advance, begin, issue, player } from '../src/game/simulation'
import {
  ARMY_SIZE,
  DEPLOYMENT,
  CORPS,
  OPENING,
  RADIUS,
  distance,
  strength,
  type Battle,
  type Snapshot,
} from '../src/game/shared'
import { DEAD, GONE, REST, RUN, STRIDE, coordinate, frame, packet } from '../src/game/frames'
import { Motion } from '../src/world/motion'

const empty = new Set<number>()
function step(b: Battle, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 10); i++) advance(b, 0.1, empty)
}
function casualtyDuel(kind: number, count: number, other: number, distance: number) {
  const b = begin([player(0), player(1)], 12)
  for (const f of b.formations) f.hp = 0
  const f = b.formations[kind],
    o = b.formations[5]
  Object.assign(f, { x: 0, z: 0, angle: Math.PI, hp: (100 * count) / CORPS[kind].soldiers })
  Object.assign(o, { x: 0, z: -distance, angle: 0, hp: (100 * other) / CORPS[o.kind].soldiers, brace: true })
  return { b, f, o }
}
function makePacket(b: Battle) {
  const message: Snapshot = { type: 'state', stage: 'battle', players: b.players, countdown: null, battle: b }
  const bytes = frame(JSON.stringify(message), ranks(b).encode(b.time))
  const data = packet(bytes.buffer)
  if (data.type !== 'state' || !data.battle) throw Error('missing battle')
  return data.battle
}
test('outnumbered foot soldiers sprint away, stop, and can be ordered back into battle', () => {
  const { b, f, o } = casualtyDuel(0, 9, 85, 18)
  issue(b, b.players[0], { type: 'attack', target: o.id, ids: [0] })
  const start = distance(f, o)
  step(b, 0.1)
  expect(f.phase).toBe('flee')
  expect(f.target).toBeNull()
  expect(f.fallBack).toBeDefined()
  expect(ranks(b).encode(b.time)[5] & RUN).toBe(RUN)
  step(b, 4.9)
  expect(f.phase).toBe('flee')
  expect(distance(f, o)).toBeGreaterThan(start + 13)
  step(b, 1.3)
  expect(f.phase).toBe('halted')
  expect(f.moving).toBe(false)
  expect(f.fallBack).toBeNull()
  step(b, 4)
  const stop = { x: f.x, z: f.z }
  step(b, 10)
  expect(distance(f, stop)).toBeLessThan(0.5)
  expect(strength(f)).toBe(9)
  issue(b, b.players[0], { type: 'attack', target: o.id, ids: [0] })
  step(b, 2)
  expect(f.target).toBe(o.id)
  expect(distance(f, o)).toBeLessThan(distance(stop, o) - 3)
})
test('cavalry break for a shorter sprint and the server holds orders until they stop', () => {
  const { b, f } = casualtyDuel(4, 6, 84, 18)
  step(b, 1)
  expect(f.phase).toBe('flee')
  issue(b, b.players[0], { type: 'move', ids: [4], x: -33, z: -50 })
  step(b, 2.5)
  expect(f.phase).toBe('flee')
  expect(f.z).toBeGreaterThan(17)
  step(b, 0.6)
  expect(f.phase).toBe('halted')
  expect(f.moving).toBe(false)
  step(b, 5.4)
  expect(f.moving).toBe(true)
  expect(f.goal).toEqual({ x: -33, z: -50 })
})
test('nearby pressure, small numbers and an enemy advantage are all required to flee', () => {
  for (const [n, m, d] of [
    [11, 12, 12],
    [6, 60, 47],
    [60, 156, 19],
  ]) {
    const { b, f } = casualtyDuel(0, n, m, d)
    step(b, 0.1)
    expect(f.phase).not.toBe('flee')
  }
})
test('live soldiers choose nearby opponents, break ranks and die in place with stable IDs', () => {
  const { b, f, o } = casualtyDuel(0, 60, 60, 15)
  o.brace = false
  issue(b, b.players[0], { type: 'engage', ids: [0] })
  issue(b, b.players[1], { type: 'engage', ids: [5] })
  const roster = ranks(b)
  const man = roster.men[0]
  man.life = 0.00001
  const before = makePacket(b)
  const motion = new Motion()
  motion.sample(before, before, 0, 0.016)
  expect(before.ranks).toHaveLength(2 * ARMY_SIZE * STRIDE)
  expect(coordinate(before.ranks!, 0)).toBeCloseTo(man.x, 1)
  for (let t = 0; t < 180 && man.life > 0; t++) step(b, 0.1)
  expect(man.life).toBe(0)
  const dead = makePacket(b)
  const point = { x: man.x, z: man.z }
  expect(dead.ranks![5]).toBe(DEAD)
  motion.sample(dead, dead, b.time, 0.1)
  expect(motion.units[0][0].fall).toBeGreaterThan(0)
  const firstSurvivors = b.players[0].troops
  expect(firstSurvivors).toBeLessThan(60)
  expect(roster.men.filter((m) => m.life && m.group.f === f).length).toBe(strength(f))
  expect(
    new Set(roster.men.filter((m) => m.life && m.group.f === f).map((m) => m.opponent?.id)).size
  ).toBeGreaterThan(5)
  step(b, 5)
  const after = makePacket(b)
  motion.sample(after, after, b.time, 0.1)
  expect(motion.units[0][0].fall).toBeCloseTo(5)
  expect(distance(man, point)).toBe(0)
  const returning = new Motion()
  returning.sample(after, after, b.time, 0.1)
  expect(returning.units[0][0].fall).toBeGreaterThan(4)
  expect(b.players[0].troops).toBeLessThanOrEqual(firstSurvivors)
  expect(roster.men.every((m) => Number.isFinite(m.x + m.z + m.life))).toBe(true)
  const old = { ...after, time: man.death + REST - 0.1, ranks: roster.encode(man.death + REST - 0.1) }
  const gone = { ...old, time: old.time + 0.2, ranks: roster.encode(old.time + 0.2) }
  expect(gone.ranks[5]).toBe(GONE)
  motion.sample(old, gone, old.time + 0.1, 0.1)
  expect(distance(motion.units[0][0], point)).toBeLessThan(0.02)
  motion.sample(old, gone, gone.time, 0.1)
  expect(motion.units[0][0].visible).toBe(false)
})
test('survivors at the boundary stay in the valley even during a retreat', () => {
  const { b, f, o } = casualtyDuel(0, 22, 83, 16)
  f.z += RADIUS - 4
  o.z += RADIUS - 4
  step(b, 6)
  for (const m of ranks(b).men) if (m.life) expect(Math.hypot(m.x, m.z)).toBeLessThanOrEqual(RADIUS + 0.001)
})
test('idle infantry react to arrows, explicit orders to hold keep them in place', () => {
  for (const order of ['stop', 'brace', undefined] as const) {
    const { b, f, o } = casualtyDuel(3, 96, 160, 60)
    o.brace = false
    if (order) issue(b, b.players[1], { type: order, ids: [5] })
    step(b, 8)
    expect(o.hitAt).toBeGreaterThan(0)
    if (order) {
      expect(o.target).toBeNull()
      expect(distance(f, o)).toBeGreaterThan(59)
    } else {
      expect(o.target).toBe(f.id)
      expect(distance(f, o)).toBeLessThan(56)
    }
  }
})
test('archers on Engage shift their line after several volleys, a fixed attack stays put', () => {
  for (const auto of [true, false]) {
    const { b, f, o } = casualtyDuel(3, 96, 160, 60)
    issue(b, b.players[0], { type: auto ? 'engage' : 'attack', ids: [3], target: o.id })
    const start = { ...f }
    step(b, 16.3)
    if (auto) {
      expect(f.phase).toBe('skirmish')
      expect(distance(f, start)).toBeGreaterThan(8)
    } else {
      expect(f.phase).toBe('volley')
      expect(distance(f, start)).toBeLessThan(0.5)
    }
  }
})

test('the first half minute of a pitched infantry duel produces substantial losses on both sides', () => {
  const size = CORPS[0].soldiers
  const trials = 10
  const casualties = [0, 0]
  for (let serial = 1; serial <= trials; serial++) {
    const { b, f, o } = casualtyDuel(0, size, size, 22)
    b.serial = serial
    b.time = OPENING
    f.z = 22
    o.z = 0
    issue(b, b.players[0], { type: 'attack', ids: [f.id], target: o.id })
    issue(b, b.players[1], { type: 'attack', ids: [o.id], target: f.id })
    step(b, 30)
    casualties[0] += size - strength(f)
    casualties[1] += size - strength(o)
  }
  for (const n of casualties) {
    expect(n / trials).toBeGreaterThan(size * 0.18)
    expect(n / trials).toBeLessThan(size * 0.45)
  }
}, 20_000)
test('mounted troops outrun infantry and the heavily armoured guard is distinctly slower', () => {
  const b = begin([player(0), player(1)], 28)
  const start = b.formations.map((f) => ({ ...f }))
  for (const f of b.formations.slice(0, 5)) {
    issue(b, b.players[0], { type: 'move', ids: [f.id], x: f.x, z: f.z - 180 })
  }
  step(b, 6)
  const [legion, guard, spear, archer, horse] = b.formations.slice(0, 5).map((f) => distance(start[f.id], f))
  expect(guard).toBeLessThan(10)
  expect(guard).toBeLessThan(0.65 * legion)
  expect(horse).toBeGreaterThan(3.4 * spear)
  expect(horse).toBeGreaterThan(3 * archer)
  expect(horse).toBeGreaterThan(6.5 * guard)
})
test('a cavalry attack clears the spear screen before turning in on the bow line', () => {
  const b = begin([player(0), player(1)], 31)
  for (const f of b.formations) f.hp = 0
  const [horse, spears, bow] = [b.formations[4], b.formations[7], b.formations[8]]
  Object.assign(horse, { x: 0, z: 100, angle: Math.PI, hp: 100 })
  Object.assign(spears, { x: 0, z: 49, angle: 0, hp: 100, brace: true })
  Object.assign(bow, { x: 0, z: 0, angle: 0, hp: 100 })
  issue(b, b.players[0], { type: 'attack', target: bow.id, ids: [4] })
  step(b, 0.2)
  expect(horse.phase).toBe('flank')
  expect(Math.abs(horse.via!.x)).toBeGreaterThan(30)
  let nearest = Infinity,
    arrived = false
  for (let i = 0; i < 240; i++) {
    step(b, 0.1)
    nearest = Math.min(nearest, distance(spears, horse))
    if (bow.struckBy === horse.id) {
      arrived = true
      break
    }
  }
  expect(nearest).toBeGreaterThan(25)
  expect(horse.target).toBe(bow.id)
  expect(strength(spears)).toBe(CORPS[2].soldiers)
  expect(arrived).toBe(true)
  step(b, 6)
  expect(strength(bow)).toBeLessThan(CORPS[3].soldiers)
})
test('a direct movement order can pull riders away from an automatic flank', () => {
  const b = begin([player(0), player(1)], 12)
  const f = b.formations[4]
  Object.assign(f, { x: 0, z: -DEPLOYMENT + 109 })
  issue(b, b.players[0], { type: 'engage', ids: [4] })
  step(b, 0.2)
  expect(f.phase).toBe('flank')
  issue(b, b.players[0], { type: 'move', ids: [4], x: 75, z: 75 })
  step(b, 0.2)
  expect(f.via).toBeNull()
  expect(f.target).toBeNull()
  expect(f.goal).toEqual({ x: 75, z: 75 })
})

function archeryTrial(guard = -1, x = 0, z = 16, serial = 2) {
  const b = begin([player(0), player(1)], serial)
  b.time = OPENING
  for (const f of b.formations) f.hp = 0
  const [a, d] = [b.formations[3], b.formations[8]]
  Object.assign(a, { x: 0, z: 62, angle: Math.PI, hp: 100 })
  Object.assign(d, { x: 0, z: 0, angle: 0, hp: 100 })
  if (guard >= 0) Object.assign(b.formations[guard + 5], { x, z, angle: 0, hp: 100, brace: true })
  issue(b, b.players[0], { type: 'attack', ids: [a.id], target: d.id })
  issue(b, b.players[1], { type: 'stop', ids: [d.id] })
  step(b, 0.1)
  return { b, d }
}

test('only a heavy screen between the bows and an attacker protects against volleys', () => {
  for (const [guard, x, z, id] of [
    [1, 0, 16, 6],
    [0, 0, 16, 5],
    [2, 0, 16, null],
    [1, 26, 16, null],
    [1, 0, -12, null],
    [1, 0, 32, null],
  ] as const) {
    const { b, d } = archeryTrial(guard, x, z)
    expect(d.screen).toBe(id)
    expect(makePacket(b).formations[d.id].screen).toBe(id)
  }
  const { b, d } = archeryTrial(1)
  issue(b, b.players[1], { type: 'move', ids: [6], x: 37, z: 16 })
  step(b, 17)
  expect(d.screen).toBeNull()
  const losses = [0, 0, 0]
  for (let serial = 1; serial <= 8; serial++)
    for (const kind of [-1, 0, 1]) {
      const { b, d } = archeryTrial(kind, 0, 16, serial)
      step(b, 30)
      losses[kind + 1] += CORPS[3].soldiers - strength(d)
    }
  expect(losses[0]).toBeGreaterThan(8 * 14)
  expect(losses[2]).toBeLessThan(losses[1])
  expect(losses[1]).toBeLessThan(losses[0] * 0.63)
  expect(losses[2]).toBeLessThan(losses[0] * 0.35)
})

test('individual casualties close up the surviving line without reassigning a slot or reviving the fallen', () => {
  const { b, d } = archeryTrial()
  const roster = ranks(b)
  const motion = new Motion()
  const living = () => {
    const wire = makePacket(b)
    motion.sample(wire, wire, b.time, 0.1)
    return motion.units[d.id].filter((m) => m.visible && !m.fall)
  }
  function span(men: { x: number }[]) {
    const x = men.map((m) => m.x)
    return Math.max(...x) - Math.min(...x)
  }
  const start = span(living())
  let previous = new Set(living().map((m) => m.id))
  for (let n = 0; n < 12; n++) {
    step(b, 5)
    const survivors = living()
    expect(survivors).toHaveLength(strength(d))
    expect(survivors.every((m) => previous.has(m.id) && roster.men[m.id].life > 0)).toBe(true)
    expect(new Set(survivors.map((m) => m.id)).size).toBe(survivors.length)
    previous = new Set(survivors.map((m) => m.id))
  }
  expect(previous.size).toBeLessThan(CORPS[3].soldiers * 0.67)
  expect(span(living())).toBeLessThan(start * 0.8)
})
