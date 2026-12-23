import { ranks } from '../src/game/ranks'
import { expect, test } from 'bun:test'
import { advance, begin, issue, player, resign } from '../src/game/simulation'
import { RADIUS, ARMY_SIZE, DRAW, TIME_LIMIT, distance, type Battle } from '../src/game/shared'

const nobody = new Set<number>()
function step(b: Battle, t: number) {
  for (let i = 0; i < t * 10; i++) advance(b, 0.1, nobody)
}
function duel() {
  return begin([player(0), player(1)], 1)
}
test('orders affect only the issuing army, keep rank spacing and stay in bounds', () => {
  const b = duel(),
    f = b.formations
  issue(b, b.players[0], { type: 'move', ids: [0, 1, 2, 3, 4], x: 0, z: 0 })
  expect(new Set(f.slice(0, 5).map((u) => JSON.stringify(u.goal))).size).toBe(5)
  issue(b, b.players[1], { type: 'move', ids: [0, 6], x: 888, z: 788 })
  expect(distance(f[0].goal!, { x: 0, z: 0 })).toBeLessThan(25)
  expect(distance(f[6].goal!, { x: 0, z: 0 })).toBeCloseTo(RADIUS)
  issue(b, b.players[0], { type: 'attack', ids: [0], target: 1 })
  expect(f[0].target).toBeNull()
  issue(b, b.players[0], { type: 'move', ids: [0], x: NaN, z: -35 })
  expect(distance(f[0].goal!, { x: 0, z: 0 })).toBeLessThan(25)
  issue(b, b.players[0], { type: 'brace', ids: [0] })
  expect(f[0].brace).toBe(true)
  expect(f[0].goal).toBeNull()
  issue(b, b.players[0], { type: 'stop', ids: [0] })
  expect(f[0].brace).toBe(false)
})
test('holding ground gives no advantage, multiple survivors draw at one hour', () => {
  const b = duel()
  Object.assign(b.formations[0], { x: 0, z: 0 })
  Object.assign(b.formations[1], { x: 111, z: 4 })
  Object.assign(b.formations[2], { x: -111, z: -4 })
  b.formations[6].hp = 1
  step(b, 5)
  b.time = TIME_LIMIT - 1
  expect(b.winner).toBeNull()
  expect(b.players[0].troops).toBe(ARMY_SIZE)
  expect(b.players[1].troops).toBeLessThan(ARMY_SIZE)
  expect('banners' in b).toBe(false)
  expect('score' in b.players[0]).toBe(false)
  step(b, 2)
  expect(b.winner).toBe(DRAW)
  expect(b.reason).toBe('Time limit')
  const finished = JSON.stringify(b)
  step(b, 1)
  issue(b, b.players[0], { type: 'attack', target: 5, ids: [1] })
  expect(JSON.stringify(b)).toBe(finished)
})
function finalDuel() {
  const b = duel()
  for (const f of b.formations) f.hp = 0
  Object.assign(b.formations[0], { hp: 0.625, x: 0, z: 0.71, angle: Math.PI })
  Object.assign(b.formations[5], { hp: 0.625, x: 0, z: -0.71, angle: 0 })
  return b
}
test('an inspired attack inflicts 50% more damage with no healing or repeated rallies', () => {
  function damage(inspired: boolean) {
    const b = finalDuel()
    b.formations[0].fighting = 5
    const [a, e] = [ranks(b).men[0], ranks(b).men[ARMY_SIZE]]
    a.life = 0.73
    const start = e.life
    if (inspired) issue(b, b.players[0], { type: 'rally', ids: [] })
    expect(a.life).toBe(0.73)
    step(b, 0.1)
    if (inspired) {
      issue(b, b.players[0], { type: 'rally', ids: [] })
      expect(b.players[0].rallied).toBe(0)
    }
    return start - e.life
  }
  const normal = damage(false)
  expect(normal).toBeGreaterThan(0)
  expect(damage(true)).toBeCloseTo(normal * 1.5, 5)
})
test('last surviving army wins immediately, even with just one soldier', () => {
  const b = finalDuel()
  ranks(b).men[ARMY_SIZE].life = 0.00001
  advance(b, 0.1, nobody)
  expect(b.players.map((p) => p.troops)).toEqual([1, 0])
  expect(b.winner).toBe(0)
  expect(b.reason).toBe('Last army standing')
})
test('a simultaneous final exchange causes a draw without a seat-order tiebreak', () => {
  const b = finalDuel()
  ranks(b).men[0].life = ranks(b).men[ARMY_SIZE].life = 0.00001
  advance(b, 0.1, nobody)
  expect(b.players.map((p) => p.troops)).toEqual([0, 0])
  expect(b.winner).toBe(DRAW)
  expect(b.reason).toBe('Mutual destruction')
})
test('armies keep fighting after a third side falls and eliminated seats cannot issue orders', () => {
  const b = begin([player(3), player(0), player(2)], 22)
  for (const f of b.formations) if (f.owner === 0) f.hp = 0
  Object.assign(b.formations[5], { hp: 0.01, x: 0, z: -55 })
  Object.assign(b.formations[3], { x: 0, z: 0 })
  issue(b, b.players[0], { type: 'attack', target: 5, ids: [3] })
  ranks(b).men[ARMY_SIZE].life = 0.0001
  step(b, 2.6)
  expect(b.players[1].troops).toBe(0)
  expect(b.winner).toBeNull()
  expect(b.formations[b.formations[3].target!].owner).toBe(2)
  issue(b, b.players[1], { type: 'engage', ids: [5, 6, 7, 8, 9] })
  step(b, 70)
  expect(b.formations.filter((f) => f.owner === 0 && f.hp > 0)).toHaveLength(0)
  expect(b.formations[5].target).toBeNull()
  resign(b, b.players[2])
  expect(b.winner).toBe(3)
})
test('Engage picks living enemies and computer armies make contact at every size', () => {
  for (let n = 2; n <= 5; n++) {
    const b = begin(
      Array.from({ length: n }, (_, i) => player(i, i > 0)),
      1
    )
    issue(b, b.players[0], { type: 'engage', ids: [0, 1, 2, 3, 4] })
    for (const f of b.formations.slice(0, 5)) {
      expect(f.target).not.toBeNull()
      expect(b.formations[f.target!].owner).not.toBe(f.owner)
    }
    step(b, 94)
    expect(b.players.some((p) => p.troops < ARMY_SIZE)).toBe(true)
    expect(b.formations.some((f) => f.hitAt !== undefined)).toBe(true)
    expect(b.formations.every((f) => Number.isFinite(f.x + f.z + f.angle))).toBe(true)
  }
}, 20000)
test('a manual attack overrides opportunistic Engage and only a new order can break a brace', () => {
  const b = duel(),
    legion = b.formations[0],
    priority = b.formations[7]
  issue(b, b.players[0], { type: 'engage', ids: [0] })
  expect(legion.seeking).toBe(true)
  Object.assign(priority, { x: legion.x, z: legion.z - 22 })
  step(b, 2)
  expect(legion.target).toBe(priority.id)
  issue(b, b.players[0], { type: 'attack', ids: [0], target: 8 })
  expect(legion.seeking).toBe(false)
  step(b, 3)
  expect(legion.target).toBe(8)
  issue(b, b.players[0], { type: 'brace', ids: [0] })
  step(b, 1)
  expect(legion.target).toBeNull()
  expect(legion.moving).toBe(false)
})
