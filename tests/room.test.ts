import { ranks } from '../src/game/ranks'
import { describe, expect, test } from 'bun:test'
import { Room, type Peer } from '../src/game/room'
import { ARMY_SIZE, COUNTDOWN, TIME_LIMIT, OPENING, DRAW, openingSeconds } from '../src/game/shared'

const deploy = OPENING * 1000
function enter(r: Room, time = 0, token?: string) {
  const c: Peer = { id: null, token: '', send() {} }
  r.join(c, token, time)
  return c
}
describe('the one-room lifecycle', () => {
  test('the flyover clock belongs to the original armies, independent of spectators and disconnects', () => {
    for (const count of [2, 3, 4, 5]) {
      const r = new Room()
      const seats = Array.from({ length: count }, () => enter(r))
      r.action(seats[0], { type: 'start' }, 0)
      const end = (20 + 2 * (count - 2)) * 1000
      r.update(2000)
      r.leave(seats[1], 2000)
      const watcher = enter(r, 3000)
      expect(watcher.id).toBeNull()
      r.update(end - 100)
      expect(r.battle!.opening).toBe(true)
      r.action(seats[0], { type: 'move', ids: [0], x: 1, z: 2 }, end - 1)
      expect(r.battle!.formations[0].goal).toBeNull()
      r.update(end)
      expect(r.battle!.opening).toBe(false)
      r.action(seats[0], { type: 'move', ids: [0], x: 1, z: 2 }, end)
      expect(r.battle!.formations[0].goal).toEqual({ x: 1, z: 2 })
    }
  })
  test('Start now needs two armies, and only a lone player can add one computer', () => {
    const r = new Room(),
      a = enter(r)
    r.action(a, { type: 'start' }, 0)
    expect(r.battle).toBeNull()
    expect(r.snapshot(1).countdown).toBeNull()
    r.action(a, { type: 'computer' }, 107)
    r.action(a, { type: 'computer' }, 108)
    expect(r.players).toHaveLength(2)
    expect(r.snapshot(108).countdown).toBe(COUNTDOWN)
    r.action(a, { type: 'start' }, 200)
    expect(r.snapshot(200).stage).toBe('battle')
    expect(r.battle?.formations).toHaveLength(10)
    expect(r.battle?.time).toBe(0)
    const initial = structuredClone(r.battle!.formations)
    r.update(deploy + 199)
    expect(r.battle?.opening).toBe(true)
    r.action(a, { type: 'engage', ids: [0, 1, 2, 3, 4] }, deploy + 199)
    r.action(a, { type: 'resign' }, deploy + 199)
    expect(r.battle!.formations).toEqual(initial)
    r.update(deploy + 200)
    expect(r.battle?.opening).toBe(false)
    expect(r.battle?.time).toBe(20)
    expect(r.battle!.formations).toEqual(initial)
    r.update(deploy + 300)
    expect(r.battle!.formations[0].target).toBeNull()
    expect(r.battle!.formations.filter((f) => f.owner === 1).every((f) => f.moving)).toBe(true)
  })
  test('countdown cancels below two, retains its deadline on a third join, and starts exactly at 60 seconds', () => {
    const r = new Room(),
      a = enter(r),
      b = enter(r, 12345)
    r.action(a, { type: 'computer' }, 12400)
    expect(r.players.every((p) => !p.bot)).toBe(true)
    expect(r.snapshot(13345).countdown).toBe(59)
    r.leave(b, 14000)
    expect(r.snapshot(14000).countdown).toBeNull()
    enter(r, 15000)
    enter(r, 24000)
    r.update(74999)
    expect(r.snapshot(74999).countdown).toBe(1)
    r.update(75000)
    expect(r.battle!.players).toHaveLength(3)
  })
  test('five people take priority over AI, spectators cannot start, freed lobby seats are filled', () => {
    const r = new Room(),
      a = enter(r)
    r.action(a, { type: 'computer' }, 10)
    const others = Array.from({ length: 5 }, () => enter(r, 20))
    expect(r.players).toHaveLength(5)
    expect(r.players.some((p) => p.bot)).toBe(false)
    expect(others[4].id).toBeNull()
    r.action(others[4], { type: 'start' }, 30)
    expect(r.battle).toBeNull()
    r.leave(others[1], 40)
    expect(others[4].id).toBe(others[1].id)
    r.action(a, { type: 'start' }, 60)
    expect(r.battle?.formations).toHaveLength(25)
    const extra = enter(r, 65)
    expect(extra.id).toBeNull()
    r.action(extra, { type: 'move', ids: [0], x: 0, z: 0 }, 70)
    expect(r.battle?.formations[0].goal).toBeNull()
  })
  test('dropped clients have a grace period, then AI coverage and exclusive seat recovery', () => {
    const r = new Room(),
      a = enter(r),
      b = enter(r)
    r.action(a, { type: 'start' }, 20)
    r.update(deploy + 20)
    r.leave(b, deploy + 60)
    const f = r.battle!.formations[5]
    expect(r.players[1].online).toBe(false)
    r.update(deploy + 10050)
    expect(f.goal).toBeNull()
    for (let i = deploy + 10100; i < deploy + 14500; i += 100) r.update(i)
    expect(f.target).not.toBeNull()
    const replacement = enter(r, deploy + 14500, b.token)
    expect(replacement.id).toBe(1)
    expect(enter(r, deploy + 14501, b.token).id).toBeNull()
    r.action(replacement, { type: 'stop', ids: [5] }, deploy + 14502)
    r.update(deploy + 16500)
    expect(f.target).toBeNull()
  })
  test('surviving armies draw on the one-hour wall clock cutoff even if the simulation is paused', () => {
    const r = new Room(),
      a = enter(r),
      b = enter(r)
    r.action(a, { type: 'start' }, 100)
    r.update(deploy + 100)
    r.action(a, { type: 'move', ids: [0], x: 1, z: 2 }, deploy + 101)
    r.update(TIME_LIMIT * 1000 + 99)
    expect(r.battle?.winner).toBeNull()
    r.update(TIME_LIMIT * 1000 + 100)
    expect(r.battle?.winner).toBe(DRAW)
    expect(r.battle?.time).toBe(3600)
    expect(r.snapshot(3600100).stage).toBe('result')
    r.action(a, { type: 'again' }, 3600101)
    expect(r.battle).toBeNull()
    expect(r.players.map((p) => p.troops)).toEqual([ARMY_SIZE, ARMY_SIZE])
    expect(r.snapshot(3600101).countdown).toBe(60)
  })
  test('empty lobby never strands a computer, abandoned battles recycle', () => {
    const r = new Room(),
      a = enter(r)
    r.action(a, { type: 'computer' }, 0)
    r.leave(a, 10)
    expect(r.players).toHaveLength(0)
    const b = enter(r, 20)
    r.action(b, { type: 'computer' }, 25)
    r.action(b, { type: 'start' }, 30)
    r.leave(b, 100)
    r.update(45100)
    expect(r.snapshot(45100).stage).toBe('lobby')
    expect(r.players).toHaveLength(0)
  })
})

test('a three-way elimination is broadcast and the eliminated seat can spectate, never respawn', () => {
  const deploy = openingSeconds(3) * 1000
  const r = new Room(),
    a = enter(r),
    b = enter(r),
    c = enter(r)
  r.action(a, { type: 'start' }, 0)
  r.update(deploy)
  const roster = ranks(r.battle!)
  for (const m of roster.men)
    if (m.group.f.owner === 1) {
      m.life = 0.0001
      m.group.losses = true
      if (m.id !== ARMY_SIZE) m.life = 0
    }
  const final = roster.men[ARMY_SIZE]
  Object.assign(final, { x: roster.men[0].x, z: roster.men[0].z - 1.3, angle: 0 })
  r.update(deploy + 100)
  expect(r.snapshot(deploy + 100).stage).toBe('battle')
  expect(r.players[1].troops).toBe(0)
  r.leave(b, deploy + 200)
  const rejoined = enter(r, deploy + 300, b.token)
  expect(rejoined.id).toBe(1)
  r.action(rejoined, { type: 'engage', ids: [5] }, deploy + 400)
  r.action(rejoined, { type: 'rally', ids: [] }, deploy + 410)
  for (let t = deploy + 500; t < 70000; t += 500) r.update(t)
  expect(r.players[1].troops).toBe(0)
  expect(r.battle!.formations[5].hp).toBe(0)
  expect(r.battle!.formations[5].target).toBeNull()
  r.action(c, { type: 'resign' }, 70100)
  expect(r.battle?.winner).toBe(a.id)
  expect(r.snapshot(70100).stage).toBe('result')
})
