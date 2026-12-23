import { CORPS, clamp, type Battle } from '../game/shared'
import { RADIAN, STRIDE, DEAD, GONE, FIGHT, RUN, HURT, SWING, coordinate, bodyAge } from '../game/frames'

export class Pose {
  x = 0
  z = 0
  angle = 0
  walk = 0
  fight = 0
  swing = -20
  hurt = -20
  hitX = 0
  hitZ = 0
  death = Infinity
  fall = 0
  detail = -1
  visible = true
  flags = 0
  speed = 0
  travel = 0
  constructor(readonly id: number) {}
}

/** Blend two complete snapshots by permanent roster index, including casualties outside the camera. */
export class Motion {
  units: Pose[][] = []
  highlighted?: ReadonlySet<number>
  private serial = -1
  clear() {
    this.serial = -1
    this.highlighted = undefined
    this.units = []
  }
  sample(from: Battle, to: Battle, t: number, dt: number) {
    const a = from.ranks,
      b = to.ranks
    if (!a || !b) return
    const fresh = this.serial !== to.serial
    if (fresh) {
      let slot = 0
      this.units = to.formations.map((f) =>
        Array.from({ length: CORPS[f.kind].soldiers }, () => new Pose(slot++))
      )
      this.serial = to.serial
    }
    const u = clamp((t - from.time) / Math.max(0.0001, to.time - from.time), 0, 1)
    const blend = fresh ? 1 : 1 - Math.exp(-dt * 11)
    const lead = u >= 0.995
    for (const group of this.units)
      for (const m of group) {
        const p = m.id * STRIDE
        const flags = (lead ? b : a)[p + 5]
        m.visible = flags !== GONE
        if (!m.visible) continue
        const x = coordinate(a, p),
          z = coordinate(a, p + 2)
        // A removed body has no position in the next packet. Never blend it towards the map corner.
        const blendTo = b[p + 5] === GONE ? 0 : u
        m.x = x + (coordinate(b, p) - x) * blendTo
        m.z = z + (coordinate(b, p + 2) - z) * blendTo
        const facing = a[p + 4]
        const delta = ((b[p + 4] - facing + 128) & 255) - 128
        m.angle = (facing + delta * blendTo) * RADIAN
        const stamp = lead ? to.time : from.time
        if (flags >= DEAD) {
          if (m.flags < DEAD) {
            m.death = stamp - bodyAge(flags)
            m.hurt = m.death
            m.hitX = m.x
            m.hitZ = m.z
          }
          m.flags = flags
          m.fall = Math.max(0.001, t - m.death)
          m.fight = m.walk = 0
          continue
        }
        m.speed = (flags & 7) / 7
        m.travel += dt * m.speed * (flags & RUN ? 1.48 : 1)
        m.walk += (m.speed - m.walk) * blend
        m.fight += ((flags & FIGHT ? 1 : 0) - m.fight) * blend
        if (flags & SWING && !(m.flags & SWING)) m.swing = stamp
        if (flags & HURT && !(m.flags & HURT)) {
          m.hurt = stamp
          m.hitX = m.x + Math.sin(m.angle) * 0.46
          m.hitZ = m.z + Math.cos(m.angle) * 0.46
        }
        m.flags = flags
      }
  }
}
