import {
  CORPS,
  RADIUS,
  RALLY_DURATION,
  RALLY_BONUS,
  dimensions,
  clamp,
  distance,
  strength,
  within,
} from './shared'
import type { Battle, Formation, Point } from './shared'
import { bridgeOffset, channel, riverSpeed } from './river'
import { STRIDE, DEAD, REST, GONE, FIGHT, RUN, HURT, SWING, SCALE, RADIAN } from './frames'

const REACH = [1.63, 1.73, 2.72, 1.35, 2.15]
const BODY = [0.54, 0.55, 0.54, 0.488, 1.09]
const CELL = 3.25
const WIDTH = 2 * Math.ceil((RADIUS + 20) / CELL)
const MID = WIDTH / 2
const NEIGHBORS = [-WIDTH - 1, -WIDTH, -WIDTH + 1, -1, 0, 1, WIDTH - 1, WIDTH, WIDTH + 1]

function turn(angle: number, target: number, speed: number) {
  const a = target - angle
  return angle + clamp(a <= -Math.PI || a > Math.PI ? Math.atan2(Math.sin(a), Math.cos(a)) : a, -speed, speed)
}

class Soldier {
  x = 0
  z = 0
  angle = 0
  vx = 0
  vz = 0
  dx = 0
  dz = 0
  blocked = 0
  forwardX = 0
  forwardZ = 0
  // Slot is the permanent identity for arrows and network frames. The place
  // in the line can change when the ranks close up around a casualty.
  width: number
  seed: number
  slot: number
  flank: number
  pace: number
  side = 0
  depth = 0
  life = 1
  death = -Infinity
  attack = -10
  hurt = -10
  swing = 0
  fight = false
  opponent?: Soldier
  nextChoice = 0
  nearest?: Soldier
  space = 0
  cell = 0
  next = -1
  constructor(
    readonly id: number,
    readonly group: Group,
    rng: () => number
  ) {
    this.width = BODY[group.f.kind]
    this.slot = group.alive.length
    this.seed = rng()
    this.flank = rng() * 2 - 1
    this.pace = 0.85 + rng() * 0.33
    this.life = 0.74 + 0.52 * rng()
    this.angle = group.f.angle
  }
}

class Group {
  alive: Soldier[] = []
  hold: Point
  destination?: Point
  enemy?: Group
  direction = 0
  travel = 0
  mode: 'hold' | 'march' | 'close' | 'escape' = 'hold'
  speed = 0
  power = 0
  chargeUntil = -1
  lastEnemy = -20
  lastContact = -20
  shotsFromHere = 0
  shiftUntil = -1
  shift?: Point
  nextWheel = 0
  flankTarget = -1
  flankUntil = 0
  outer?: Point
  nextBreak = 0
  nextPanic = 0
  holdOrdered = false
  standUntil = 0
  underArrows = -1
  fleeing = false
  disorderUntil = -1
  rallyUntil = -1
  recovery?: Point
  column = false
  lineDirty = false
  nextDress = 0
  losses = false
  clock = 0
  shock = 0
  cohesion = 100
  crowd = 0
  constructor(readonly f: Formation) {
    this.hold = { x: f.x, z: f.z }
    f.phase = 'formed'
    f.cohesion = 100
    f.spread = 11
  }
  cancelFlank() {
    this.f.via = null
    this.outer = undefined
    this.flankTarget = -1
  }
  dress(spawn = false) {
    this.lineDirty = false
    const { cols, gap, row } = dimensions(this.f.kind)
    const count = this.alive.length
    if (!count) return
    const files = this.column ? (this.f.kind === 4 ? 6 : 11) : cols
    const across = Math.min(count, files, Math.round(cols * Math.sqrt(count / CORPS[this.f.kind].soldiers)))
    const s = Math.sin(this.f.angle),
      c = Math.cos(this.f.angle)
    // Sort a working copy. The spatial grid needs the real roster in ID order.
    // Fill nearby vacancies before asking men in the rear to step forward.
    const ordered = spawn ? this.alive : this.alive.slice().sort((a, b) => (b.x - a.x) * s + (b.z - a.z) * c)
    if (!spawn)
      for (let i = 0; i < count; i += across) {
        const rank = ordered.slice(i, i + across).sort((a, b) => (a.x - b.x) * c - (a.z - b.z) * s)
        for (let j = 0; j < rank.length; j++) ordered[i + j] = rank[j]
      }
    let sx = 0,
      sz = 0
    for (let i = 0; i < count; i++) {
      const m = ordered[i]
      const size = Math.min(across, count - Math.floor(i / across) * across)
      m.side = ((i % across) - (size - 1) * 0.5) * gap + m.flank * 0.16
      m.depth = ((Math.ceil(count / across) - 1) * 0.5 - Math.floor(i / across)) * row + (m.seed - 0.5) * 0.33
      sx += m.side
      sz += m.depth
    }
    for (const m of this.alive) {
      m.side -= sx / count
      m.depth -= sz / count
      if (spawn) {
        m.x = this.f.x + c * m.side + s * m.depth
        m.z = this.f.z - s * m.side + c * m.depth
      }
    }
  }
}

type Hit = { source: Soldier; target: Soldier; damage: number; at: number; range: boolean }

// Project onto the actual line of fire. A flanking rider, a rear attack
// or an enemy inside the screen bypasses a shield wall protecting the bows.
function cover(bow: Formation, guard: Formation, attacker: Point) {
  if (!guard.hp || guard.phase === 'broken' || guard.phase === 'flee' || guard.phase === 'regroup') return 0
  const x = attacker.x - bow.x,
    z = attacker.z - bow.z,
    d = Math.hypot(x, z)
  const gx = guard.x - bow.x,
    gz = guard.z - bow.z
  if (d < 2 || gx * gx + gz * gz > 26 * 26) return 0
  const ahead = (gx * x + gz * z) / d
  if (ahead < 1 || ahead > d + 1) return 0
  const side = Math.abs(gx * z - gz * x) / d
  const width = clamp(guard.spread ?? 11, 3, 12)
  const screen = clamp((width + 6 - side) / 8, 0, 1) * Math.min(1, strength(guard) / 44)
  return screen * (guard.kind === 1 ? 1 : 0.7)
}

export class Ranks {
  readonly men: Soldier[] = []
  private groups: Group[]
  private grid = new Int32Array(WIDTH * WIDTH).fill(-1)
  private hits: Hit[] = []
  private shots: Hit[] = []
  private seed = 6721
  private rng = () => {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  constructor(b: Battle) {
    // Only the server rolls damage, assigns opponents and owns casualties. The serial varies rematches.
    this.seed += Math.imul(b.serial, 2113)
    this.groups = b.formations.map((f) => {
      const g = new Group(f),
        n = strength(f)
      for (let i = 0; i < CORPS[f.kind].soldiers; i++) {
        const m = new Soldier(this.men.length, g, this.rng)
        this.men.push(m)
        if (i < n) g.alive.push(m)
        else m.life = 0
      }
      g.dress(true)
      return g
    })
  }

  private screen(bow: Formation, attacker: Point) {
    const base = bow.id - bow.kind
    const guards = this.groups[base + 1].f,
      legion = this.groups[base].f
    const a = cover(bow, guards, attacker),
      b = cover(bow, legion, attacker)
    return { id: Math.max(a, b) > 0.08 ? (a >= b ? guards.id : legion.id) : null, protection: Math.max(a, b) }
  }

  dismiss(owner: number) {
    for (const g of this.groups)
      if (g.f.owner === owner) {
        for (const m of g.alive) {
          m.life = 0
          m.death = -Infinity
        }
        g.alive.length = 0
      }
  }

  order(f: Formation, stop: boolean) {
    const g = this.groups[f.id]
    g.shift = undefined
    g.cancelFlank()
    g.shotsFromHere = 0
    g.holdOrdered = stop
    g.underArrows = -1
    if (stop) g.hold = { x: f.x, z: f.z }
    if (f.phase !== 'broken' && f.phase !== 'flee') {
      g.fleeing = false
      g.recovery = undefined
      f.fallBack = null
      g.rallyUntil = -1
      g.disorderUntil = -1
    }
  }

  // A fresh, independently decodable WebSocket frame. Dead slots keep their identity until the next match.
  encode(time: number) {
    const bytes = new Uint8Array(this.men.length * STRIDE)
    for (const m of this.men) {
      const i = m.id * STRIDE
      const age = time - m.death
      if (!m.life && age >= REST) {
        bytes[i + 5] = GONE
        continue
      }
      const x = Math.round(m.x * SCALE) + 32768,
        z = Math.round(m.z * SCALE) + 32768
      bytes[i] = x
      bytes[i + 1] = x >> 8
      bytes[i + 2] = z
      bytes[i + 3] = z >> 8
      bytes[i + 4] = Math.round(m.angle / RADIAN)
      if (!m.life) {
        bytes[i + 5] = DEAD + (age < 3.2 ? Math.min(31, Math.round(age * 10)) : 32 + Math.floor(age - 3.2))
        continue
      }
      const speed = Math.sqrt(m.vx * m.vx + m.vz * m.vz)
      bytes[i + 5] =
        Math.min(7, Math.round((7 * speed) / CORPS[m.group.f.kind].speed)) |
        (m.fight ? FIGHT : 0) |
        (time >= m.attack && time - m.attack < 0.25 ? SWING : 0) |
        (time - m.hurt < 0.25 ? HURT : 0) |
        (m.group.mode === 'escape' || speed > CORPS[m.group.f.kind].speed * 1.22 ? RUN : 0)
    }
    return bytes
  }

  private neighbours() {
    // Only inspect occupied local cells, visiting each pair at most once. No all-pairs crowd pass.
    const buckets = this.grid
    buckets.fill(-1)
    for (const g of this.groups) {
      g.crowd = 0
      for (const m of g.alive) {
        const slot = Math.floor(m.x / CELL + MID) + Math.floor(m.z / CELL + MID) * WIDTH
        m.nearest = undefined
        m.space = CELL * CELL
        m.blocked = 0
        m.forwardX = Math.sin(m.angle)
        m.forwardZ = Math.cos(m.angle)
        m.dx = m.dz = 0
        m.cell = slot
        m.next = buckets[slot]
        buckets[slot] = m.id
      }
    }
    for (const g of this.groups) {
      if (!g.alive.length) continue
      for (const m of g.alive) {
        for (let cell = 0; cell < 9; cell++) {
          let j = buckets[m.cell + NEIGHBORS[cell]]
          while (j > m.id) {
            const other = this.men[j]
            j = other.next
            const x = m.x - other.x,
              z = m.z - other.z
            const d2 = x * x + z * z
            if (d2 > CELL * CELL) continue
            const ally = g.f.owner === other.group.f.owner
            if (!ally) {
              if (d2 < m.space) {
                m.space = d2
                m.nearest = other
              }
              if (d2 < other.space) {
                other.space = d2
                other.nearest = m
              }
            }
            const packed = g.mode === 'close' || other.group.mode === 'close'
            const gap = (m.width + other.width) * (packed ? 1.1 : 1) + (ally ? 0 : 0.12)
            if ((!packed && d2 >= gap * gap) || d2 > gap * gap * 2.8) continue
            const d = Math.sqrt(d2)
            if (packed && ally && d > 0.01) {
              const trust = clamp((gap * 1.67 - d) * 1.37, 0, 1)
              const a = -(x * m.forwardX + z * m.forwardZ) / d
              const b = (x * other.forwardX + z * other.forwardZ) / d
              m.blocked = Math.max(m.blocked, clamp((a - 0.49) * 2.4, 0, 1) * trust)
              other.blocked = Math.max(other.blocked, clamp((b - 0.49) * 2.4, 0, 1) * trust)
            }
            if (d >= gap) continue
            const force = (gap - d) * 0.51
            const px = d > 0.001 ? x * (force / d) : force,
              pz = d > 0.001 ? z * (force / d) : 0
            const w = g.f.brace ? 0.4 : other.group.f.brace ? 1.6 : 1
            m.dx += px * w
            m.dz += pz * w
            other.dx -= px * (2 - w)
            other.dz -= pz * (2 - w)
          }
        }
        if (m.nearest) g.crowd++
      }
    }
  }
  private withdraw(g: Group, foe: Group, t: number, kind: 'broken' | 'wheel' | 'skirmish') {
    const f = g.f
    g.shift = undefined
    g.cancelFlank()
    g.shotsFromHere = 0
    const angle = Math.atan2(f.x - foe.f.x, f.z - foe.f.z)
    const side = this.rng() > 0.5 ? 1 : -1
    const mounted = kind === 'wheel',
      skirmish = kind === 'skirmish'
    let a = angle + side * (mounted ? 1.21 : skirmish ? 0.74 : 0.36 + this.rng() * 0.44)
    const gap = mounted ? 51 : skirmish ? 31 : 45 + this.rng() * 22
    // A retreat near the rim wheels across the slope, away from the edge of the playable field.
    if (Math.hypot(f.x + gap * Math.sin(a), f.z + gap * Math.cos(a)) > RADIUS - 8) {
      a = Math.atan2(-f.x, -f.z) + side * 1.17
    }
    g.recovery = within(f.x + gap * Math.sin(a), f.z + gap * Math.cos(a), RADIUS - 6)
    f.fallBack = g.recovery
    g.disorderUntil = t + (mounted ? 3.25 : skirmish ? 6.4 : 6.4 + this.rng() * 4.1)
    g.rallyUntil = g.disorderUntil + (mounted ? 1.8 : skirmish ? 1.7 : 9 + this.rng() * 6)
    g.nextWheel = g.rallyUntil + 9 + this.rng() * 6
    g.nextBreak = g.rallyUntil + 23 + this.rng() * 12
    g.chargeUntil = -1
    f.phase = kind
    f.brace = false
    f.charge = 0
    g.lineDirty = true
    g.shock = 0
  }
  private panic(g: Group, foe: Group, time: number) {
    // A depleted, outnumbered cohort breaks contact for a short sprint and then holds its ground.
    // Any new command issued during the sprint can take effect once the survivors stop.
    this.withdraw(g, foe, time, 'broken')
    const f = g.f
    const angle = Math.atan2(g.recovery!.x - f.x, g.recovery!.z - f.z)
    const run = f.kind === 4 ? 3.8 : 5.5
    const distance = run * CORPS[f.kind].speed * 1.46
    g.recovery = within(f.x + Math.sin(angle) * distance, f.z + Math.cos(angle) * distance, RADIUS - 4)
    g.fleeing = true
    g.disorderUntil = time + run
    g.rallyUntil = g.disorderUntil + 5
    g.nextPanic = time + 72
    g.standUntil = g.rallyUntil + 3
    f.phase = 'flee'
    f.fallBack = g.recovery
    f.target = null
    f.goal = null
    f.crossing = undefined
    f.seeking = false
  }
  // Pick a side once per run at the bow line. Plan in the rider's approach coordinates,
  // allowing extra space for spears. Recomputing the side every tick causes abrupt reversals.
  private flank(g: Group, target: Group, time: number) {
    const f = g.f,
      goal = target.f
    const d = distance(f, goal)
    if (g.flankTarget !== goal.id) g.cancelFlank()
    if (f.via && (distance(f, f.via) < 5 || time >= g.flankUntil || d < 24)) {
      f.via = d < 24 ? null : (g.outer ?? null)
      g.outer = undefined
      if (f.via) g.flankUntil = time + distance(f, f.via) / CORPS[4].speed + 1.5
    }
    if (g.flankTarget === goal.id || d < 38 || d > 164) return
    const x = (goal.x - f.x) / d,
      z = (goal.z - f.z) / d
    let left = 0,
      right = 0,
      first = Infinity,
      blocked = false
    for (const o of this.groups) {
      if (!o.alive.length || o.f.owner === f.owner || o.f.kind >= 3) continue
      const dx = o.f.x - f.x,
        dz = o.f.z - f.z
      const ahead = dx * x + dz * z,
        side = dx * z - dz * x
      if (ahead < 6 || ahead > d + 14 || Math.abs(side) > 62) continue
      const clearance = (o.f.spread ?? 11) + (o.f.kind === 2 ? 23 : 17)
      left = Math.min(left, side - clearance)
      right = Math.max(right, side + clearance)
      if (Math.abs(side) < clearance) {
        blocked = true
        first = Math.min(first, ahead)
      }
    }
    if (!blocked) return
    // Cross out beyond the line before riding past it. A single diagonal to the rear
    // can clip the near corner of a spear square and trap the entire charge.
    const forward = Math.min(d * 0.5, Math.max(10, first * 0.55))
    let best = Infinity
    for (const offset of [left - 13, right + 13]) {
      const front = { x: f.x + forward * x + offset * z, z: f.z + forward * z - offset * x }
      const rear = { x: goal.x + offset * z, z: goal.z - offset * x }
      const rim = Math.max(Math.hypot(front.x, front.z), Math.hypot(rear.x, rear.z))
      const cost =
        distance(f, front) + distance(front, rear) + distance(rear, goal) + 4 * Math.max(0, rim - RADIUS + 18)
      if (cost < best) {
        best = cost
        f.via = within(front.x, front.z, RADIUS - 13)
        g.outer = within(rear.x, rear.z, RADIUS - 13)
      }
    }
    g.flankTarget = goal.id
    g.flankUntil = time + distance(f, f.via!) / CORPS[4].speed + 2
  }
  private plan(b: Battle, g: Group, dt: number) {
    const f = g.f,
      unit = CORPS[f.kind],
      time = b.time
    if (f.arrows && time - (f.volleyAt ?? 0) > 2.4) f.arrows = undefined
    f.fallBack = g.recovery ?? null
    const horse = f.kind === 4,
      bow = f.kind === 3
    const commander = b.players.find((p) => p.id === f.owner)!
    const inspired = time - commander.rallied < RALLY_DURATION
    // More armies leave more survivors to fight the next engagement. Long battles also wear
    // down armour evenly. Neither factor removes a soldier without a real enemy strike.
    const pace = 1.28 * Math.sqrt(1 + 0.21 * (b.players.length - 2))
    const fatigue = 1 + 0.66 * clamp((time - 900) / 480, 0, 1) + 1.3 * clamp((time - 1380) / 420, 0, 1)
    g.power = unit.power * (inspired ? 1 + RALLY_BONUS : 1) * pace * fatigue
    let nearest: Group | undefined,
      range = Infinity,
      opposition = 0
    for (const o of this.groups) {
      if (!o.alive.length || o.f.owner === f.owner) continue
      const dx = o.f.x - f.x,
        dz = o.f.z - f.z,
        d2 = dx * dx + dz * dz
      if (d2 < 28 ** 2) opposition += o.alive.length
      if (d2 < range) {
        range = d2
        nearest = o
      }
    }
    range = Math.sqrt(range)
    const attacker = f.struckBy === undefined ? undefined : this.groups[f.struckBy]
    if (bow) {
      // Show cover toward the immediate threat. Incoming volleys can bypass
      // a screen facing a different army even when that army is closer.
      const underFire = range > 23 && attacker?.alive.length && time - (f.hitAt ?? -10) < 4
      const danger = underFire ? attacker : nearest
      f.screen = danger ? this.screen(f, danger.f).id : null
    }
    if (g.lineDirty && time >= g.nextDress && !g.recovery) {
      g.dress()
      g.nextDress = time + 0.64
    }
    // An idle cohort under repeated fire closes the distance. Halt and Brace explicitly keep it put.
    const archer = attacker
    if (
      !bow &&
      !f.brace &&
      !g.holdOrdered &&
      !g.recovery &&
      !f.goal &&
      f.target === null &&
      archer?.f.kind === 3 &&
      archer.alive.length &&
      time > g.standUntil &&
      time - (f.hitAt ?? -10) < 5.3
    ) {
      if (g.underArrows < 0) g.underArrows = time
      else if (time - g.underArrows >= 4.1) {
        f.target = archer.f.id
        f.seeking = true
        g.underArrows = -1
      }
    } else g.underArrows = -1
    const named = f.target !== null ? this.groups[f.target] : undefined
    const near = g.crowd > 0 || range < 17
    if (g.crowd) g.lastContact = time
    if (near) g.lastEnemy = time
    const combat = g.crowd > 0 || time - g.lastContact < 1.2
    const movingOrder = !!f.goal
    const breaking = g.recovery && time < g.rallyUntil
    const opposing = nearest?.f
    // Cohesion is a limit on sustained pressure, never a second health pool.
    if (!breaking) {
      const sustained = combat ? 1.48 + Math.min(0.88, g.crowd / (g.alive.length * 0.45)) : 0
      const shock = g.shock
      const fortitude = (f.brace ? 0.53 : 1) * (f.kind === 1 ? 0.75 : 1) * (inspired ? 0.5 : 1)
      const rest = !combat && time - g.lastContact > 3 ? 3.75 : 0
      g.cohesion = clamp(g.cohesion + rest * dt - (sustained * dt + shock) * fortitude, 0, 100)
      if (
        nearest &&
        time >= g.nextPanic &&
        g.alive.length <= unit.soldiers * 0.32 &&
        opposition >= Math.max(g.alive.length + 2, g.alive.length * 1.6) &&
        (range < 21 || combat)
      ) {
        this.panic(g, nearest, time)
      } else if (
        nearest &&
        time > g.nextBreak &&
        g.alive.length > Math.max(6, unit.soldiers * 0.085) &&
        g.cohesion <= 17 &&
        (combat || time - g.lastEnemy < 5)
      ) {
        this.withdraw(g, nearest, time, 'broken')
      } else if (nearest && !movingOrder && !f.brace && f.target !== null && time >= g.nextWheel) {
        if (horse && combat && g.clock > 6.4 && g.alive.length >= 4) {
          this.withdraw(g, nearest, time, 'wheel')
        } else if (bow && (f.screen == null || combat) && range < 23 && g.alive.length > 6 && g.clock > 1.2) {
          this.withdraw(g, nearest, time, 'skirmish')
        }
      }
    }
    g.shock = 0
    g.clock = near || (bow && range < 23) ? g.clock + dt : 0
    f.cohesion = Math.round(g.cohesion)
    g.enemy = undefined
    g.mode = 'hold'
    g.speed = unit.speed * riverSpeed(f.x, f.z)
    g.travel = 0
    g.direction = f.angle
    g.destination = undefined
    f.moving = false
    f.fighting = null
    if (g.recovery) {
      if (time < g.rallyUntil) {
        const scattering = time < g.disorderUntil
        if (!scattering && g.fleeing) {
          if (f.phase !== 'halted') {
            g.hold = { x: f.x, z: f.z }
            f.phase = 'halted'
            f.fallBack = null
            g.dress()
          }
          f.fallBack = null
          g.mode = 'hold'
          g.cohesion = Math.min(100, g.cohesion + dt * 12)
          return
        }
        if (!scattering && f.phase !== 'regroup') {
          f.phase = 'regroup'
          g.dress()
        }
        g.cohesion = clamp(g.cohesion + dt * (scattering ? 1.75 : 8), 0, 100)
        g.mode = scattering ? 'escape' : 'march'
        g.destination = g.recovery
        g.speed *= scattering ? 1.52 : 1.29
        this.navigate(g, dt)
        return
      }
      g.recovery = undefined
      f.fallBack = null
      g.fleeing = false
      g.cohesion = 100
      g.hold = { x: f.x, z: f.z }
    }
    const hunting = horse && !movingOrder && !f.brace && named?.f.kind === 3 && named.alive.length > 0
    if (hunting) this.flank(g, named!, time)
    else if (horse) g.cancelFlank()
    let threat = named?.alive.length ? named : nearest
    if (!hunting && near && nearest && (!named || !named.alive.length || distance(f, named.f) > 30))
      threat = nearest
    const enemy = threat?.f
    const d = enemy ? distance(f, enemy) : Infinity
    f.phase = 'formed'
    if (
      g.shift &&
      (movingOrder ||
        combat ||
        f.screen != null ||
        !f.seeking ||
        time >= g.shiftUntil ||
        distance(f, g.shift) < 1)
    )
      g.shift = undefined
    if (
      bow &&
      !combat &&
      !movingOrder &&
      f.seeking &&
      f.screen == null &&
      enemy &&
      d > 29 &&
      d <= unit.range &&
      !g.shift &&
      g.shotsFromHere >= 4 + (f.owner % 2) &&
      time - (f.volleyAt ?? -10) > 1.94
    ) {
      // A free-ranging archer line steps across the slope after several volleys. A direct order to
      // hold or attack from the current spot wins. Stay inside bow range throughout the move.
      const turn = (Math.floor(time / 19) + f.owner) % 2 === 0 ? 1 : -1
      const angle = Math.atan2(enemy.x - f.x, enemy.z - f.z)
      const side = (14 + 3 * Math.sin(time)) * turn
      const ahead = clamp(d - 48, -4, 11)
      g.shift = within(
        f.x + Math.sin(angle) * ahead + Math.cos(angle) * side,
        f.z + Math.cos(angle) * ahead - Math.sin(angle) * side,
        RADIUS - 9
      )
      g.shiftUntil = time + 6
      g.shotsFromHere = 0
    }
    const escort = bow && f.screen != null ? this.groups[f.screen].f : undefined
    if (
      escort &&
      f.seeking &&
      !combat &&
      !movingOrder &&
      enemy &&
      d > unit.range &&
      escort.target !== null &&
      !escort.brace
    ) {
      // Free-ranging archers trail an advancing screen. A direct order always wins.
      const behind = 14 / d
      g.mode = 'march'
      g.shift = undefined
      g.destination = { x: escort.x + (f.x - enemy.x) * behind, z: escort.z + (f.z - enemy.z) * behind }
    } else if (f.via) {
      g.mode = 'march'
      g.destination = f.via
      f.phase = 'flank'
    } else if (g.shift) {
      g.mode = 'march'
      f.phase = 'skirmish'
      g.destination = g.shift
      f.fallBack = g.shift
      g.speed *= 1.21
    } else if (!movingOrder && enemy && threat && !f.brace && !bow && (named || range < 16 || combat)) {
      if (d < 29 || (near && !hunting)) {
        g.enemy = threat
        g.mode = 'close'
        if (f.charge > 20 && d < 22) {
          g.chargeUntil = time + (horse ? 3.6 : 2.8)
          f.charge = 0
        }
        f.phase = time < g.chargeUntil || !combat ? 'charge' : 'melee'
        if (combat) f.fighting = enemy.id
        g.speed *= time < g.chargeUntil ? 1.36 : 1.02
        g.destination = enemy
      } else {
        g.mode = 'march'
        g.destination = enemy
      }
    } else if (!movingOrder && bow && threat && enemy && d <= unit.range) {
      g.enemy = threat
      f.phase = combat ? 'melee' : 'volley'
      f.fighting = enemy.id
      g.hold = { x: f.x, z: f.z }
      g.direction = Math.atan2(enemy.x - f.x, enemy.z - f.z)
      f.angle = turn(f.angle, g.direction, dt * 1.72)
    } else if (movingOrder || (named && !f.brace)) {
      g.mode = 'march'
      g.destination = f.goal ?? named?.f
    } else if (combat && opposing) {
      f.fighting = opposing.id
      f.phase = 'melee'
      g.enemy = nearest
    }
    if (g.destination) this.navigate(g, dt)
    if (combat && !f.brace && g.mode === 'close') {
      // Track the actual front so the formation does not spring back to its old position after the fight.
      g.hold = { x: f.x, z: f.z }
    }
  }
  private navigate(g: Group, dt: number) {
    const f = g.f
    let goal = g.destination!
    if (goal === f.goal && f.crossing) {
      const threshold = f.kind === 4 ? 2 : 1
      if (distance(f, f.crossing[0]) < threshold) f.crossing.shift()
      if (f.crossing.length) goal = f.crossing[0]
      else f.crossing = undefined
    }
    const d = distance(f, goal)
    if (d < 0.65 && g.mode !== 'close') {
      if (f.goal && !g.recovery) f.goal = null
      g.mode = 'hold'
      g.hold = { x: goal.x, z: goal.z }
      return
    }
    g.direction = Math.atan2(goal.x - f.x, goal.z - f.z)
    f.angle = turn(f.angle, g.direction, dt * (g.mode === 'close' ? 1.6 : 1.31))
    g.travel = Math.min(g.speed, d / dt)
    f.moving = g.mode !== 'close' || d > 6
    if (g.mode === 'march' && !g.recovery) f.charge = Math.min(32, f.charge + g.travel * dt)
  }

  // A soldier keeps his own opponent briefly. Nearby threats take priority over crossing a packed melee.
  private choose(m: Soldier, group: Group, time: number) {
    const close = m.nearest
    if (close && (!m.opponent || !m.opponent.life || distance(m, m.opponent) > 2.68 || m.space < 1.75)) {
      m.opponent = close
      m.nextChoice = time + 1.1 + m.seed
    }
    if (!m.opponent?.life || time >= m.nextChoice || (m.opponent.group !== group && !close)) {
      const opponents = group.alive
      let target = close,
        best = close ? m.space - 3 : Infinity
      for (let j = 0; j < 5 && !close; j++) {
        const e = opponents[Math.floor(this.rng() * opponents.length)]
        const dx = e.x - m.x,
          dz = e.z - m.z,
          d = dx * dx + dz * dz
        if (d < best) {
          best = d
          target = e
        }
      }
      m.opponent = target
      m.nextChoice = time + 1.2 + 2.6 * this.rng()
    }
    return m.opponent!
  }

  private walk(g: Group, time: number, dt: number) {
    const f = g.f
    const sine = Math.sin(f.angle),
      cos = Math.cos(f.angle)
    // Turn a north/south march into a deeper column before the front
    // reaches a parapet. Leave enough room for the last rider to clear it.
    // The two thresholds keep a halt or a small turn from re-sorting the ranks.
    const offset = bridgeOffset(f.x)
    const toBridge = channel(f.x) - f.z
    const along = Math.abs(toBridge)
    const column = g.column
      ? offset < 8 && (along < (f.kind === 4 ? 57 : 49) || (along < 78 && cos * toBridge > 0))
      : g.mode === 'march' &&
        offset < 5 &&
        Math.abs(cos) > 0.87 &&
        (along < 43 || (along < (f.kind === 4 ? 74 : 57) && cos * toBridge > 0))
    if (column !== g.column) {
      g.column = column
      g.dress()
    }
    let tx = Math.sin(g.direction) * g.travel,
      tz = Math.cos(g.direction) * g.travel
    if (g.mode === 'march' && f.target !== null && !g.recovery) {
      for (const other of this.groups) {
        if (other === g || other.f.owner !== f.owner || other.f.id === f.screen || !other.alive.length) continue
        const dx = f.x - other.f.x,
          dz = f.z - other.f.z
        const d = Math.sqrt(dx * dx + dz * dz)
        if (d < 22 && d > 0.01) {
          const force = Math.min(1.8, (22 - d) * 0.42) / d
          tx += dx * force
          tz += dz * force
        }
      }
    }
    const escaping = g.mode === 'escape'
    const closing = g.mode === 'close'
    const hold = g.mode === 'hold'
    const baseX = hold ? g.hold.x : f.x,
      baseZ = hold ? g.hold.z : f.z
    const horse = f.kind === 4,
      archer = f.kind === 3
    const returning = f.phase === 'regroup'
    const reach = REACH[f.kind]
    const speed = g.speed
    const tether = (horse ? 26 : 20) * Math.max(0.24, Math.sqrt(f.hp / 100))
    let sx = 0,
      sz = 0,
      xx = 0,
      zz = 0
    for (const m of g.alive) {
      m.fight = false
      let vx = 0,
        vz = 0,
        facing = f.angle
      let cap = speed * m.pace
      let enemy = m.nearest
      if (closing && g.enemy) enemy = this.choose(m, g.enemy, time)
      if (escaping) {
        m.opponent = undefined
        const spread =
          f.phase === 'broken' ? 1.15 : f.phase === 'flee' ? 0.73 : f.phase === 'wheel' ? 0.46 : 0.69
        const a = g.direction + spread * m.flank + 0.19 * Math.sin(time * 2.3 + m.seed * 10)
        vx = Math.sin(a) * cap
        vz = Math.cos(a) * cap
        facing = a
      } else if (enemy && (closing || (hold && !f.brace && (!archer || m.space < 3.3)))) {
        const x = enemy.x - m.x,
          z = enemy.z - m.z
        const d = Math.sqrt(x * x + z * z) || 0.00001
        const nx = x / d,
          nz = z / d
        const touching = d < reach + (enemy.group.f.kind === 4 ? 0.5 : 0)
        const around = m.side > 0 ? 1 : -1
        const beat = time * (1.43 + m.seed * 0.83) + m.seed * 51
        const crowd = -(m.dx * nx + m.dz * nz)
        const loose = clamp((d - reach) / 4, 0, 1)
        const rush = clamp((d - reach * 0.96) * 2.15, -1.7, cap)
        // Split around an obstacle, or step around the far shoulder to reach a target in the rear.
        const blocked = Math.max(m.blocked, clamp(crowd * 8, 0, 1))
        const wing = around * (loose * (0.6 + Math.abs(m.side) * 0.23) + blocked * (0.76 + loose * 1.52))
        const side = Math.cos(beat) * (0.69 + 0.73 * m.seed) + wing
        const backStep = clamp(1 - (time - Math.max(m.hurt, m.attack - 0.1)) * 1.6, 0, 1) * 1.6
        const step = rush * (1 - blocked * 0.93) + (1 - loose) * Math.sin(beat * 1.54) * 0.98 - backStep
        vx = nx * step + nz * side
        vz = nz * step - nx * side
        facing = Math.atan2(x, z)
        if (d > reach + 1.8) facing = Math.atan2(vx, vz)
        m.fight = d < reach + 1
        if (touching) this.sword(m, enemy, time, d, facing)
      } else {
        m.opponent = undefined
        const arc = returning ? 1.7 : 1
        let dx = baseX + cos * m.side + sine * m.depth - m.x
        let dz = baseZ - sine * m.side + cos * m.depth - m.z
        const k = Math.min(3.6, (speed * arc) / Math.max(0.05, Math.sqrt(dx * dx + dz * dz)))
        vx = tx + dx * k
        vz = tz + dz * k
        cap = speed * (returning ? 1.65 : 1.42)
        if (vx * vx + vz * vz > 0.22) facing = Math.atan2(vx, vz)
        if (archer && g.enemy && f.phase === 'volley') m.fight = true
        if (enemy && !returning && m.space < (reach + 0.33) ** 2) {
          facing = Math.atan2(enemy.x - m.x, enemy.z - m.z)
          m.fight = true
          this.sword(m, enemy, time, Math.sqrt(m.space), facing)
        }
      }
      if (closing) {
        // Keep stragglers in touch with the rest of the assault while allowing local encirclement.
        const x = f.x - m.x,
          z = f.z - m.z,
          d2 = x * x + z * z
        if (d2 > tether * tether) {
          const d = Math.sqrt(d2)
          const weight = Math.min(1, (d - tether) * 0.11)
          vx = vx * (1 - weight) + (weight * x * cap) / d
          vz = vz * (1 - weight) + (weight * z * cap) / d
          if (weight > 0.46) facing = Math.atan2(vx, vz)
        }
      }
      const sq = vx * vx + vz * vz
      if (sq > cap * cap) {
        const k = cap / Math.sqrt(sq)
        vx *= k
        vz *= k
      }
      const v = clamp(dt * (horse ? 4.7 : 7.3), 0, 1)
      m.vx += (vx - m.vx) * v
      m.vz += (vz - m.vz) * v
      const force = Math.min(1, (horse ? 0.58 : 0.37) / Math.max(0.001, Math.abs(m.dx), Math.abs(m.dz)))
      m.x += m.vx * dt + m.dx * force
      m.z += m.vz * dt + m.dz * force
      if (m.x * m.x + m.z * m.z > RADIUS * RADIUS) {
        const k = RADIUS / Math.sqrt(m.x * m.x + m.z * m.z)
        m.x *= k
        m.z *= k
      }
      m.angle = turn(m.angle, facing, dt * (horse ? 4 : 5.7))
      sx += m.x
      sz += m.z
      xx += m.x * m.x
      zz += m.z * m.z
    }
    const n = g.alive.length
    f.x = sx / n
    f.z = sz / n
    const dev = Math.max(0, (xx + zz) / n - f.x * f.x - f.z * f.z)
    f.spread = clamp(Math.round(Math.sqrt(dev) * 1.56), 2, 32)
    if (!f.brace && (g.mode === 'march' || closing)) g.hold = { x: f.x, z: f.z }
    if (archer && g.enemy && f.phase === 'volley' && time - (f.volleyAt ?? -10) >= 3.69999)
      this.volley(g, g.enemy, time)
  }
  private sword(m: Soldier, enemy: Soldier, time: number, d: number, facing: number) {
    const g = m.group,
      f = g.f
    if (!f.brace && g.mode === 'march' && !f.goal && !f.via && f.kind !== 3) f.phase = 'melee'
    f.fighting ??= enemy.group.f.id
    const ready = time >= m.swing && Math.cos(m.angle - facing) > 0.1
    if (!ready || d > REACH[f.kind] + (enemy.group.f.kind === 4 ? 0.58 : 0.12)) return
    m.attack = time
    m.swing = time + 1.42 + this.rng() * 1.28
    const charging = time < g.chargeUntil
    let power = g.power
    const target = enemy.group.f
    if (f.kind === 2 && target.kind === 4) power *= 2.21
    if (f.kind === 0 && target.kind === 2) power *= 1.35
    if (f.kind === 4) power *= target.kind === 2 ? 0.49 : target.kind === 3 ? 1.94 : 1.25
    if (f.kind === 3) power *= 0.62
    if (charging && !target.brace && target.kind !== 2) power *= f.kind === 4 ? 2.9 : 1.6
    const rear = Math.sin(enemy.angle) * (m.x - enemy.x) + Math.cos(enemy.angle) * (m.z - enemy.z)
    if (rear < 0.2 * d) power *= 1.46
    this.strike(m, enemy, power, time, false)
  }
  private volley(g: Group, foe: Group, time: number) {
    const f = g.f
    if (time - (f.volleyAt ?? -10) > 6) g.shotsFromHere = 0
    g.shotsFromHere++
    f.volleyAt = time
    f.aim = foe.f.id
    const flight = 0.48 + distance(f, foe.f) * 0.018
    f.flight = flight
    f.arrows = []
    const protection = foe.f.kind === 3 ? this.screen(foe.f, f).protection : 0
    const accuracy = (foe.alive.length < 7 && !foe.f.moving ? 0.46 : 0.21) * (1 - 0.8 * protection)
    for (const m of g.alive) {
      if (m.nearest) continue
      const delay = ((m.slot * 41) % 97) * 0.0025
      m.attack = time + delay
      const target = foe.alive[Math.floor(this.rng() * foe.alive.length)]
      // Pair the real archer and destination slots. Only a minority penetrate armour.
      const hit = this.rng() < accuracy
      f.arrows.push((m.slot << 8) | target.slot | (hit ? 32768 : 0))
      if (hit) this.strike(m, target, g.power, time + flight + delay, true)
    }
  }
  private strike(m: Soldier, target: Soldier, power: number, at: number, range: boolean) {
    const f = target.group.f
    power *= f.brace ? 0.75 : 1
    if (f.kind === 1) power *= 0.88
    if (f.kind === 3) power *= range ? 2.55 : 2.15 * (1 - 0.6 * this.screen(f, m).protection)
    if (f.kind === 4) power *= 0.68
    if (f.phase === 'broken') power *= 1.35
    const deadly = this.rng() < power * (range ? 0.064 : 0.072)
    const damage = deadly ? 2 : power * (0.044 + this.rng() * 0.113) * (range ? 1.2 : 1)
    const hit = { source: m, target, damage, at, range }
    if (range) this.shots.push(hit)
    else this.hits.push(hit)
  }
  private apply(time: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const arrow = this.shots[i]
      if (arrow.at > time) continue
      this.hits.push(arrow)
      this.shots[i] = this.shots[this.shots.length - 1]
      this.shots.pop()
    }
    for (const { source: m, target: e, damage, range } of this.hits) {
      if (!e.life) continue
      const source = m.group.f,
        target = e.group.f
      source.strikeAt = time
      source.victim = target.id
      target.hitAt = time
      target.struckBy = source.id
      e.hurt = time
      if (!range) {
        const impulse = target.brace ? 0.29 : m.group.chargeUntil > time ? 2.8 : 0.9
        e.vx += Math.sin(m.angle) * impulse
        e.vz += Math.cos(m.angle) * impulse
      }
      e.life = Math.max(0, e.life - damage)
      if (!e.life) {
        e.death = time
        e.group.lineDirty = true
        e.group.losses = true
        e.group.shock += 0.88 + Math.min(3, 64 / e.group.alive.length)
      }
    }
    this.hits.length = 0
    for (const g of this.groups) {
      if (!g.alive.length) continue
      const f = g.f
      if (g.losses) {
        g.losses = false
        let n = 0
        for (const m of g.alive) if (m.life) g.alive[n++] = m
        g.alive.length = n
        f.hp = (n * 100) / CORPS[f.kind].soldiers
        if (!n) {
          f.crossing = undefined
          f.fighting = f.target = f.goal = null
          f.seeking = f.brace = f.moving = false
          f.phase = 'formed'
          f.cohesion = 0
        }
      }
    }
  }
  step(b: Battle, dt: number) {
    this.neighbours()
    for (const g of this.groups) if (g.alive.length) this.plan(b, g, dt)
    for (const g of this.groups) if (g.alive.length) this.walk(g, b.time, dt)
    this.apply(b.time)
  }
}

const fields = new WeakMap<Battle, Ranks>()
export function ranks(b: Battle) {
  let army = fields.get(b)
  if (!army) {
    army = new Ranks(b)
    fields.set(b, army)
  }
  return army
}
export function changeOrders(b: Battle, f: Formation, stop: boolean) {
  ranks(b).order(f, stop)
}
export function disband(b: Battle, owner: number) {
  fields.get(b)?.dismiss(owner)
}
