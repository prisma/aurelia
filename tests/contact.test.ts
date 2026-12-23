import { test, expect } from 'bun:test'
import { contact } from '../src/client/contact'
import { advance, begin, player } from '../src/game/simulation'
import type { Battle } from '../src/game/shared'
import { ranks } from '../src/game/ranks'

const nobody = new Set<number>()
const silent = { incoming: [], outgoing: [] }
test('a volley cues the attacker at release and its victim only after arrows reach the target', () => {
  const battle = begin([player(0), player(1), player(2)], 4)
  Object.assign(battle.formations[3], { x: 0, z: 0, angle: Math.PI })
  Object.assign(battle.formations[5], { x: 0, z: -55, angle: 0 })
  const before = structuredClone(battle)
  advance(battle, 0.1, nobody)
  const a = contact(before, battle, 0)
  expect(a.incoming).toHaveLength(0)
  expect(a.outgoing[0].arrow).toBe(true)
  expect(a.outgoing[0].source.kind).toBe(3)
  expect(a.outgoing[0].target.id).toBe(5)
  expect(contact(before, battle, 1)).toEqual(silent)
  expect(contact(before, battle, 2)).toEqual(silent)
  expect(contact(before, battle, null)).toEqual(silent)
  const archers = battle.formations[3]
  expect(archers.arrows).toHaveLength(96)
  expect(new Set(archers.arrows!.map((pair) => (pair >> 8) & 127)).size).toBe(96)
  const earliest = archers.volleyAt! + archers.flight!
  while (battle.time + 0.1 < earliest) {
    advance(battle, 0.1, nobody)
    expect(battle.formations[5].hitAt).toBeUndefined()
  }
  const incoming = structuredClone(battle)
  for (let i = 0; i < 4; i++) advance(battle, 0.1, nobody)
  const hit = contact(incoming, battle, 1)
  expect(hit.incoming[0].source.id).toBe(3)
  expect(hit.incoming[0].target.id).toBe(5)
  expect(hit.incoming[0].target.hitAt!).toBeGreaterThanOrEqual(earliest)
  expect(hit.outgoing).toHaveLength(0)
  expect(contact(incoming, battle, 0)).toEqual(silent)
  const struck = ranks(battle).men.filter((m) => m.hurt >= earliest)
  expect(struck.length).toBeGreaterThan(0)
  for (const m of struck) expect(archers.arrows!.some((a) => (a & 255) === m.slot && a & 32768)).toBe(true)
})
test('a melee exchange generates both cues, with no repeats or stale replays', () => {
  const battle = begin([player(0), player(1)], 4)
  for (const f of battle.formations) f.hp = 0
  Object.assign(battle.formations[0], { hp: 0.625, x: 0, z: 0, angle: Math.PI })
  Object.assign(battle.formations[5], { hp: 0.625, x: 0, z: -1.4, angle: 0 })
  const before = structuredClone(battle)
  advance(battle, 0.1, nobody)
  const hits = contact(before, battle, 0)
  expect(hits.incoming).toHaveLength(1)
  expect(hits.outgoing).toHaveLength(1)
  const exchanged: Battle = structuredClone(battle)
  advance(battle, 0.1, nobody)
  expect(contact(exchanged, battle, 0)).toEqual(silent)
  expect(contact(undefined, battle, 0)).toEqual(silent)
  expect(contact({ ...before, serial: 3 }, battle, 0)).toEqual(silent)
  expect(contact(before, { ...battle, time: 10 }, 0)).toEqual(silent)
})
