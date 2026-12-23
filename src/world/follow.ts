import type { PerspectiveCamera } from 'three'
import { clamp, distance, type Formation } from '../game/shared'
import { ground, smooth } from './common'
import type { Motion } from './motion'

export type View = { x: number; y: number; z: number; yaw: number; radius: number; height: number; fov: number }
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const delta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

// Interpolate around a moving focus point. A straight line between camera positions
// can pass through the ranks or even cross the point the lens is looking at.
export class CameraMove {
  private from?: View
  private current?: View
  private elapsed = 0
  private duration = 0
  private mode: 'down' | 'switch' | 'up' = 'down'
  private turn?: number
  reset() {
    this.from = this.current = undefined
  }
  begin(mode: 'down' | 'switch' | 'up', reduced = false) {
    this.from = reduced ? undefined : this.current
    this.elapsed = 0
    this.mode = mode
    this.duration = mode === 'down' ? 1.16 : mode === 'up' ? 1.02 : 0.88
    this.turn = undefined
  }
  get moving() {
    return !!this.from
  }
  apply(cam: PerspectiveCamera, dest: View, dt: number) {
    const start = this.from
    let v = dest
    if (start) {
      this.elapsed += dt
      const k = clamp(this.elapsed / this.duration, 0, 1)
      const s = smooth(k)
      if (k >= 1) this.from = undefined
      else {
        const aim = this.mode === 'down' ? smooth(k * 1.34) : this.mode === 'up' ? smooth((k - 0.16) / 0.84) : s
        // Unwrap relative to the previous frame when a target turns across north.
        this.turn ??= start.yaw
        this.turn += delta(this.turn, dest.yaw)
        const arc = 4 * s * (1 - s)
        const gap = distance(start, dest)
        const lift = this.mode === 'switch' ? Math.min(46, gap * 0.21) : Math.min(30, gap * 0.12)
        v = {
          x: mix(start.x, dest.x, aim),
          y: mix(start.y, dest.y, aim),
          z: mix(start.z, dest.z, aim),
          yaw: mix(start.yaw, this.turn, s),
          radius: mix(start.radius, dest.radius, s) + lift * arc * 0.47,
          height: mix(start.height, dest.height, s) + lift * arc,
          fov: mix(start.fov, dest.fov, s) + 3 * arc,
        }
      }
    }
    this.current = v
    const x = v.x + Math.sin(v.yaw) * v.radius,
      z = v.z + Math.cos(v.yaw) * v.radius
    const y = this.from ? Math.max(ground(x, z) + 3.4, v.y + v.height) : v.y + v.height
    cam.fov = v.fov
    cam.position.set(x, y, z)
    cam.lookAt(v.x, v.y, v.z)
    return v
  }
}

// Keep the camera and the caption on the same opponent. During a flank the
// intermediate waypoint is a steering instruction, not the subject of the shot.
export function quarry(f: Formation, forms: Formation[]) {
  if (f.fallBack || f.phase === 'halted') return
  const id = f.fighting ?? f.target
  if (id !== null && forms[id]?.hp) return forms[id]
}

export class FollowCamera {
  private heading = 0
  private manual = 0
  private elevation = 0
  private orbitDelay = 0
  private contact = 0
  private watchX = 0
  private watchZ = 0
  private eye?: number
  private range = 1
  private requested = 1

  private facing(f: Formation, foe?: Formation) {
    const aim = f.fallBack ?? f.goal ?? foe
    return aim && distance(f, aim) > 2 ? Math.atan2(f.x - aim.x, f.z - aim.z) : f.angle + Math.PI
  }
  start(f: Formation, forms: Formation[]) {
    const foe = quarry(f, forms)
    this.heading = this.facing(f, foe)
    this.contact = Number(f.phase === 'melee' || (!!foe && distance(f, foe) < 15))
    this.eye = undefined
    this.watchX = this.watchZ = 0
    this.manual = this.elevation = this.orbitDelay = 0
    this.range = this.requested = 1
  }
  orbit(dx: number, dy: number) {
    this.manual = delta(0, this.manual - dx)
    this.elevation = clamp(this.elevation + dy, -0.125, 1.04)
    this.orbitDelay = 5
  }
  zoom(by: number) {
    this.requested = clamp(this.requested * Math.exp(by), 0.52, 2.65)
  }
  view(f: Formation, forms: Formation[], motion: Motion, t: number, dt: number): View {
    const foe = quarry(f, forms)
    const clash = f.phase === 'melee' || (!!foe && distance(f, foe) < 15)
    const horse = f.kind === 4
    if (this.orbitDelay > 0) this.orbitDelay -= dt
    else {
      this.manual *= Math.exp(-dt * 1.08)
      this.elevation *= Math.exp(-dt * 1.1)
    }
    this.range = mix(this.range, this.requested, 1 - Math.exp(-dt * 9))
    this.contact = mix(this.contact, clash ? 1 : 0, 1 - Math.exp(-dt * 2))
    // Freeze the heading as the formations interpenetrate. Otherwise the
    // bearing to a rival can flip by 180 degrees in the space of one tick.
    if (!clash) {
      const angle = delta(this.heading, this.facing(f, foe))
      const max = dt * (horse ? 1.58 : 1.19)
      this.heading += clamp(angle * (1 - Math.exp(-dt * 3.2)), -max, max)
    }
    const size = Math.sqrt(f.hp / 100)
    const behind = 6.35 + (horse ? 10.8 : 6.9) * size
    // The standard is at the centre of the ranks. Put it on the left third,
    // leaving a clear view past it toward the destination of the charge.
    const offset = behind * 0.236 * Math.min(1, this.range) * Math.min(1, size * 2) * (1 - this.contact)
    const correction = foe ? Math.atan2(offset, Math.max(20, distance(f, foe))) : 0
    const yaw = this.heading + this.manual + 0.075 + correction + this.contact * 0.72
    const sx = Math.sin(yaw),
      sz = Math.cos(yaw)
    const ahead = (1 - this.contact) * (horse ? 6 : 4.5)
    let leadX = sz * offset - sx * ahead,
      leadZ = -sx * offset - sz * ahead
    if (clash) {
      // In close combat the group's centre can be empty. Prefer a living
      // soldier trading blows near the point we are already following.
      let best = Infinity
      for (const m of motion.units[f.id] ?? []) {
        if (!m.visible || m.fall || m.fight < 0.43) continue
        const dx = m.x - f.x,
          dz = m.z - f.z
        const cost =
          dx * dx +
          dz * dz +
          1.8 * ((dx - this.watchX) ** 2 + (dz - this.watchZ) ** 2) -
          (t - Math.max(m.hurt, m.swing) < 1 ? 13 : 0)
        if (cost < best) {
          best = cost
          leadX = dx + 0.67 * Math.sin(m.angle)
          leadZ = dz + 0.67 * Math.cos(m.angle)
        }
      }
    }
    const follow = this.eye === undefined ? 1 : 1 - Math.exp(-dt * 3.6)
    this.watchX = mix(this.watchX, leadX, follow)
    this.watchZ = mix(this.watchZ, leadZ, follow)
    const tx = f.x + this.watchX,
      tz = f.z + this.watchZ
    const radius = mix(behind + ahead, horse ? 14 : 12, this.contact) * this.range
    const horizontal = radius * Math.cos(this.elevation)
    const x = tx + horizontal * sx,
      z = tz + horizontal * sz
    const floor = ground(x, z),
      aim = ground(tx, tz) + (horse ? 2.19 : 1.48)
    let desired = aim + radius * mix(0.143, 0.311, this.contact) + Math.sin(this.elevation) * radius
    // Peek over the rank immediately in front of the lens and over intervening
    // crests. Limit the lift so a distant hill never turns this into a map view.
    const minHeight = horse ? 4.3 : 3.35
    if (foe && !clash && Math.abs(this.manual) < 0.5) {
      const end = ground(foe.x, foe.z) + 2.8
      let sight = desired
      for (let i = 1; i < 15; i++) {
        const u = i / 16
        const hill = ground(mix(x, foe.x, u), mix(z, foe.z, u)) + 0.76
        sight = Math.max(sight, (hill - u * end) / (1 - u))
      }
      const lift = clamp(sight - desired, 0, 3.9)
      desired += lift
    }
    for (let j = 1; j < 8; j++) {
      const u = j / 8
      const h = ground(mix(tx, x, u), mix(tz, z, u)) + 0.47
      desired = Math.max(desired, aim + (h - aim) / u)
    }
    let clear = 1.34
    for (const group of forms) {
      if (!group.hp || distance({ x, z }, group) > (group.spread ?? 14) + 22) continue
      let nearest = 36
      for (const m of motion.units[group.id] ?? []) {
        if (m.visible && !m.fall) nearest = Math.min(nearest, (x - m.x) ** 2 + (z - m.z) ** 2)
      }
      if (nearest < 30)
        clear = Math.max(
          clear,
          (group.kind === 4 ? 4.46 : 3.48) - 2 * smooth((Math.sqrt(nearest) - 1.62) / 3.85)
        )
    }
    desired = Math.max(desired, floor + clear, floor + Math.min(minHeight, minHeight * this.range))
    this.eye = mix(this.eye ?? desired, desired, 1 - Math.exp(-dt * 5.9))
    const y = Math.max(floor + 1.34, this.eye)
    // Split extra height between the lens and the aim so the horizon stays
    // visible while the back rows occupy the bottom of the frame.
    const lift =
      clamp(y - aim - radius * 0.165, 0, 4.4) *
      (1 - this.contact) *
      0.63 *
      (1 - smooth(Math.abs(this.elevation) * 5))
    return {
      x: tx,
      y: aim + lift,
      z: tz,
      yaw,
      radius: horizontal,
      height: y - aim - lift,
      fov: 47 - 3 * this.contact,
    }
  }
}
