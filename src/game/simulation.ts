import { ranks, disband, changeOrders } from './ranks'
import { bridgeRoute } from './river'
import {
  ARMY_SIZE,
  CORPS,
  DRAW,
  openingSeconds,
  RALLY,
  TIME_LIMIT,
  distance,
  home,
  strength,
  within,
} from './shared'
import type { Battle, Formation, Order, Player, Point } from './shared'

export function player(id: number, bot = false): Player {
  return { id, bot, online: !bot, troops: ARMY_SIZE, rallied: -RALLY, resigned: false }
}

export function begin(players: Player[], serial: number): Battle {
  const formations = players.flatMap((p, i) =>
    CORPS.map((_, kind) => ({
      id: i * CORPS.length + kind,
      owner: p.id,
      kind,
      hp: 100,
      ...home(i, players.length, kind),
      goal: null,
      target: null,
      seeking: false,
      fighting: null,
      brace: false,
      moving: false,
      strikeAt: -10,
      victim: null,
      charge: 0,
    }))
  )
  return { players, formations, serial, time: 0, reason: '', winner: null }
}
function halt(f: Formation, brace = false) {
  f.goal = null
  f.crossing = undefined
  f.target = null
  f.seeking = false
  f.brace = brace
  f.moving = false
  f.charge = 0
}
function march(f: Formation, goal: Point | null, target: number | null = null) {
  f.goal = goal
  f.crossing = goal ? bridgeRoute(f, goal) : undefined
  f.target = target
  f.seeking = false
  f.brace = false
}

// Pick a reachable opponent. A nearby counter or an exposed, injured unit is worth a short detour.
function opponent(b: Battle, f: Formation) {
  let best = Infinity
  let target: Formation | null = null
  for (const e of b.formations) {
    if (e.hp <= 0 || e.owner === f.owner) continue
    const d = distance(f, e)
    let cost = d + e.hp * 0.065
    // Keep an open frontage when several cohorts advance under Engage. A direct attack always wins.
    if (d > 18 && f.kind !== 3) {
      for (const ally of b.formations) {
        if (ally.owner === f.owner && ally.id !== f.id && ally.kind !== 3 && ally.hp && ally.target === e.id)
          cost += Math.min(40, (d - 18) * 1.35)
      }
    }
    if (e.id === f.target) cost -= 7
    if (d <= CORPS[f.kind].range) cost -= 15
    if (f.kind === 0 && e.kind === 2) cost -= 12
    if (f.kind === 2 && e.kind === 4) cost -= 26
    if (f.kind === 4) cost += e.kind === 2 ? 46 : e.kind === 3 ? -110 : 0
    if (cost < best) {
      best = cost
      target = e
    }
  }
  return target
}
function engage(b: Battle, f: Formation) {
  const e = opponent(b, f)
  if (e) {
    march(f, null, e.id)
    f.seeking = true
  } else halt(f)
}

export function issue(b: Battle, p: Player, o: Order) {
  if (b.opening || !p.troops || p.resigned || b.winner !== null) return
  const army = b.formations.filter((f) => f.owner === p.id && f.hp > 0)
  if (o.type === 'rally') {
    if (b.time - p.rallied < RALLY || !army.some((f) => f.fighting !== null)) return
    p.rallied = b.time
    return
  }
  if (!Array.isArray(o.ids) || o.ids.length > CORPS.length) return
  const group = army.filter((f) => o.ids.includes(f.id))
  if (!group.length) return
  if (o.type === 'engage')
    for (const f of group) {
      changeOrders(b, f, false)
      engage(b, f)
    }
  if (o.type === 'attack') {
    if (!Number.isInteger(o.target)) return
    const target = b.formations[o.target!]
    if (!target || target.owner === p.id || target.hp <= 0) return
    for (const f of group) {
      changeOrders(b, f, false)
      march(f, null, target.id)
    }
  }
  if (o.type === 'move') {
    if (![o.x, o.z].every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 10000)) return
    const goal = within(o.x!, o.z!)
    const mx = group.reduce((n, f) => n + f.x, 0) / group.length
    const mz = group.reduce((n, f) => n + f.z, 0) / group.length
    const angle = Math.atan2(goal.x - mx, goal.z - mz)
    // Form a line of up to three cohorts, archers and cavalry in the second rank.
    for (const [i, f] of group.entries()) {
      changeOrders(b, f, false)
      const side = ((i % 3) - (Math.min(3, group.length - 3 * Math.floor(i / 3)) - 1) * 0.5) * 21
      const back = group.length <= 3 ? 0 : i < 3 ? -7 : 14
      march(
        f,
        within(
          goal.x - side * Math.cos(angle) - back * Math.sin(angle),
          goal.z + side * Math.sin(angle) - back * Math.cos(angle)
        )
      )
    }
  }
  if (o.type === 'stop' || o.type === 'brace') {
    const brace = o.type === 'brace' && group.some((f) => !f.brace)
    for (const f of group) {
      changeOrders(b, f, true)
      halt(f, brace)
    }
  }
}

// A flank can take riders well away from their prey. Keep the order through both turns.
function pursuingArchers(b: Battle, f: Formation) {
  if (f.kind !== 4 || f.target === null) return false
  const target = b.formations[f.target]
  return target.kind === 3 && target.hp > 0
}
function decide(b: Battle, p: Player) {
  const mine = b.formations.filter((f) => f.owner === p.id && f.hp > 0)
  const inContact = mine.filter((f) => f.fighting !== null)
  if (inContact.length >= Math.min(2, mine.length) || inContact.some((f) => f.hp < 50))
    issue(b, p, { type: 'rally', ids: [] })
  for (const f of mine) {
    const enemy = opponent(b, f)
    if (!enemy) continue
    if (
      f.phase === 'broken' ||
      f.phase === 'regroup' ||
      f.phase === 'wheel' ||
      f.phase === 'skirmish' ||
      f.phase === 'flee' ||
      f.phase === 'halted'
    )
      continue
    const d = distance(f, enemy)
    if (pursuingArchers(b, f)) continue
    if (f.kind === 2 && enemy.kind === 4 && d < 21 && d > 10 && enemy.phase === 'charge') {
      if (!f.brace) changeOrders(b, f, true)
      halt(f, true)
    } else {
      march(f, null, enemy.id)
      f.seeking = true
    }
  }
}

function survivors(b: Battle) {
  for (const p of b.players) p.troops = 0
  for (const f of b.formations) if (f.hp > 0) b.players.find((p) => p.id === f.owner)!.troops += strength(f)
  return b.players.filter((p) => p.troops > 0)
}
export function end(b: Battle) {
  if (b.winner !== null) return
  const left = survivors(b)
  b.winner = left.length === 1 ? left[0].id : DRAW
  b.reason = left.length === 1 ? 'Last army standing' : left.length === 0 ? 'Mutual destruction' : 'Time limit'
}
function fallen(f: Formation) {
  f.hp = 0
  f.fighting = null
  halt(f)
}
export function resign(b: Battle, p: Player) {
  if (b.opening || !p.troops || b.winner !== null) return
  p.resigned = true
  disband(b, p.id)
  for (const f of b.formations) if (f.owner === p.id) fallen(f)
  if (survivors(b).length <= 1) end(b)
}

export function advance(b: Battle, dt: number, automata: ReadonlySet<number>) {
  if (b.winner !== null || b.opening) return
  // Quantize simulation time so a headless replay crosses AI and strike deadlines on the same tick as Room.
  const next = Math.min(TIME_LIMIT, Math.round((b.time + dt) * 1e6) / 1e6)
  const think =
    Math.floor(b.time / 2) !== Math.floor(next / 2) ||
    b.time === 0 ||
    b.time === openingSeconds(b.players.length)
  b.time = next
  if (think) {
    for (const p of b.players) if (p.troops && (p.bot || automata.has(p.id))) decide(b, p)
    // Engage adapts to threats within one short charge. A manual attack order keeps its named target.
    for (const f of b.formations)
      if (f.seeking && f.hp > 0) {
        if (pursuingArchers(b, f)) continue
        const nearby = opponent(b, f)
        if (nearby && distance(nearby, f) <= 40) f.target = nearby.id
      }
  }
  for (const f of b.formations) if (f.hp > 0 && f.target !== null && !b.formations[f.target].hp) engage(b, f)
  ranks(b).step(b, dt)
  if (survivors(b).length <= 1 || b.time >= TIME_LIMIT) end(b)
}
