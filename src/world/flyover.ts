import type { PerspectiveCamera } from 'three'
import { CORPS, DEPLOYMENT, OPENING, openingSeconds, clamp, dimensions, home } from '../game/shared'
import { ground, smooth } from './common'

const fieldScale = DEPLOYMENT / 179
export function overview(seat: number, count: number, aspect: number) {
  const yaw = (seat * Math.PI * 2) / count
  // Keep cavalry on both flanks in the final shot, including a five-way deployment on a laptop.
  const d = clamp(242 + (1.54 - aspect) * 65, 234, 260)
  const margin =
    count === 5 ? Math.max(0, 1.69 - aspect) * 166 : count === 4 ? Math.max(0, 1.5 - aspect) * 176 : 0
  const range = clamp(129 + (d - 242) * 0.34, 122, 151) + (count > 2 ? 10 : 4) + margin
  return {
    x: Math.sin(yaw) * range * fieldScale,
    z: Math.cos(yaw) * range * fieldScale,
    d: d * fieldScale,
    yaw,
  }
}
export const pitchAt = (d: number) =>
  0.133 + 0.21 * smooth(d / 102) + 1.07 * smooth((d / fieldScale - 170) / 350)

function bezier(a: number, b: number, c: number, d: number, t: number) {
  const v = 1 - t
  return v * v * v * a + 3 * v * v * t * b + 3 * v * t * t * c + t * t * t * d
}

// The five cuts are timed to the downbeats of the 120 BPM overture. The last shot
// keeps rolling all the way from the enemy frontage into the player's command view.
export const LOOSE = 3.03
export const TURN = 8.48
export const CROSS = 12
export const ARRIVE = 14
export const PULL_BACK = 16.45
// Negative time is the lead-in. Each extra rival gets a two-second bar
// before the main enemy review, without changing the cuts in the overture.
export const reviewTime = (time: number, count: number) => time - (openingSeconds(count) - OPENING)
const review = [
  { at: 0, kind: 4 },
  { at: 2, kind: 3 },
  { at: 4, kind: 2 },
  { at: 5.5, kind: 0 },
  { at: 7, kind: 1 },
] as const

export function inspection(time: number, count = 2) {
  const t = reviewTime(time, count)
  return t >= CROSS ? undefined : review.findLast((shot) => t >= shot.at)
}
// A call and response between the two front ranks. Stagger the rear files so
// the sword tips catch the sun in a wave, and settle before either camera departs.
export function liftedBlade(t: number, rank: number, seed: number) {
  const start = t < CROSS ? 8.12 : ARRIVE + 0.83
  const age = t - start - rank * 0.031 - seed * 0.14
  return smooth(age / 0.39) * (1 - smooth((age - 1) / 0.6))
}
// Aim at one file in the front rank. Only the lens changes position during
// each shot. A sideways camera rail with a parallel aim races past every face.
function frontRank(kind: number, column: number) {
  const origin = home(0, 2, kind)
  const { cols, gap, row } = dimensions(kind)
  return {
    x: origin.x - (column - (cols - 1) / 2) * gap,
    z: origin.z - DEPLOYMENT - ((CORPS[kind].soldiers / cols - 1) * row) / 2,
  }
}
const rider = frontRank(4, 4)
const archer = frontRank(3, 8)
const spear = frontRank(2, 7)
const legionary = frontRank(0, 8)
const guards = frontRank(1, 11)
const nearX = guards.x + 1.85,
  nearZ = guards.z - 5.16
const entranceX = 3.45,
  entranceZ = -26
const orbitStart = 12.15

// Ease into a constant angular velocity, then ease out without a speed spike
// in the middle of the turn. There is no angular jump at either end.
function steadyTurn(k: number) {
  const ease = 0.21
  if (k < ease) return (k * k) / (2 * ease * (1 - ease))
  if (k > 1 - ease) return 1 - ((1 - k) * (1 - k)) / (2 * ease * (1 - ease))
  return (k - ease / 2) / (1 - ease)
}

function world(seat: number, count: number, x: number, z: number, relative = true) {
  if (relative) z += DEPLOYMENT
  const yaw = (seat * 2 * Math.PI) / count,
    s = Math.sin(yaw),
    c = Math.cos(yaw)
  return { x: c * x + s * z, z: c * z - s * x }
}

// Coordinates are relative to a deployed army. Its front faces the valley along -Z.
export function flyover(time: number, camera: PerspectiveCamera, seat: number, count: number) {
  const t = reviewTime(clamp(time, 0, openingSeconds(count)), count)
  const mix = (a: number, b: number, k: number) => a + (b - a) * k
  const place = (
    who: number,
    x: number,
    z: number,
    h: number,
    ax: number,
    az: number,
    ah: number,
    fov: number,
    relative = true
  ) => {
    const p = world(who, count, x, z, relative),
      a = world(who, count, ax, az, relative)
    camera.position.set(p.x, ground(p.x, p.z) + h, p.z)
    camera.lookAt(a.x, ground(a.x, a.z) + ah, a.z)
    camera.fov = fov
  }
  const far = (seat + Math.floor(count / 2)) % count
  if (t < 0) {
    const remaining = Math.ceil(-t / 2)
    const foe = (seat + 1 + ((Math.floor(count / 2) - 1 + remaining) % (count - 1))) % count
    const k = smooth(remaining + t / 2)
    // An approach from the flank, a look down the infantry line, and a
    // frontal reveal. Deployment indices, unlike house IDs, are contiguous.
    if (remaining === 3) place(foe, 71 - 14 * k, -38 + 10 * k, 15 - 7 * k, 27, -1, 1.6, 49 - 3 * k)
    else if (remaining === 2) place(foe, -56 + 16 * k, -19 - 6 * k, 5.8 + 6 * k, -10, -1, 1.7, 47)
    else place(foe, -10 + 16 * k, -70 + 22 * k, 19 - 9 * k, 7, 1, 2, 54 + 2 * k)
    return foe
  }
  if (t < TURN) {
    const shot = inspection(t)!
    const index = review.indexOf(shot)
    const foe = far
    const k = (t - shot.at) / ((review[index + 1]?.at ?? TURN) - shot.at)
    const slide = 0.37 * k + 0.63 * smooth(k)
    switch (shot.kind) {
      case 4:
        // Dive quickly, decelerate, hold on a single rider for the whinny.
        place(
          foe,
          bezier(68, 51.8, 50.4, 50.2, k),
          bezier(-32, -13.4, -12.6, -11.9, k),
          bezier(10.6, 2.8, 1.96, 1.76, k),
          rider.x,
          rider.z,
          2.03,
          42 + 7 * (1 - k) ** 2
        )
        break
      case 3:
        place(foe, -17.45 + 1.9 * slide, 10.9 + 0.55 * slide, 1.33 + 0.16 * slide, archer.x, archer.z, 1.6, 44)
        break
      case 2:
        place(foe, 29.8 - 1.34 * slide, -9.6 - 0.17 * slide, 2.28 - 0.89 * slide, spear.x, spear.z, 1.64, 43)
        break
      case 0:
        place(
          foe,
          -29.53 + 1.64 * slide,
          -10 - 0.45 * slide,
          1.28 + 0.46 * slide,
          legionary.x,
          legionary.z,
          1.46,
          42
        )
        break
      case 1: {
        // As the blades rise, hand the focus from the front file to the standard.
        const lift = smooth((k - 0.46) / 0.54)
        place(
          foe,
          -2.47 * (1 - smooth(k)),
          bezier(-11, -9.55, -9.8, -orbitStart, k),
          bezier(1.49, 1.32, 1.64, 3.54, k),
          0,
          mix(guards.z, 0, lift),
          mix(1.48, 2.29, lift),
          40 + 2 * lift
        )
        break
      }
    }
    return foe
  }

  if (t < ARRIVE) {
    const pivot = world(far, count, 0, 0)
    const arrival = world(seat, count, entranceX, entranceZ)
    const front = world(seat, count, guards.x, guards.z)
    const length = Math.hypot(arrival.x - pivot.x, arrival.z - pivot.z)
    const dx = (arrival.x - pivot.x) / length,
      dz = (arrival.z - pivot.z) / length
    const sight = length * 0.56
    const lookX = pivot.x + dx * sight,
      lookZ = pivot.z + dz * sight
    const lookY = ground(lookX, lookZ) + 1.95
    const high = ground(pivot.x, pivot.z) + 14.5
    if (t < CROSS) {
      // Orbit above the crests, keeping the guards centred until the distant army
      // clears the near standards. Resolve the last angle in world space for odd seat counts.
      const k = (t - TURN) / (CROSS - TURN)
      const yaw = (far * 2 * Math.PI) / count
      const correction = Math.atan2(
        dx * Math.cos(yaw) - dz * Math.sin(yaw),
        -dx * Math.sin(yaw) - dz * Math.cos(yaw)
      )
      const turn = (Math.PI + correction) * steadyTurn(k)
      const r = bezier(orbitStart, 17.6, 21.2, 21.2, k)
      const p = world(far, count, Math.sin(turn) * r, -Math.cos(turn) * r)
      const lift = bezier(3.54, 8.1, 14.5, 14.5, k)
      const height = mix(ground(p.x, p.z), ground(pivot.x, pivot.z), smooth(k)) + lift
      const reveal = smooth((k - 0.49) / 0.51)
      camera.position.set(p.x, height, p.z)
      const liftAim = mix(
        ground(pivot.x, pivot.z) + 2.29,
        height + ((lookY - high) * r) / (21.2 + sight),
        reveal
      )
      camera.lookAt(pivot.x, liftAim, pivot.z)
      camera.fov = 42 + 8 * smooth(k)
      return far
    }
    const k = smooth((t - CROSS) / (ARRIVE - CROSS))
    const arc = 4 * k * (1 - k)
    const x = mix(pivot.x - 21.2 * dx, arrival.x, k),
      z = mix(pivot.z - 21.2 * dz, arrival.z, k)
    const y = mix(high, ground(arrival.x, arrival.z) + 6.8, k) + 61 * arc
    camera.position.set(x, y, z)
    camera.lookAt(
      mix(lookX, front.x, k),
      mix(lookY, ground(front.x, front.z) + 1.6, k) + 23 * arc,
      mix(lookZ, front.z, k)
    )
    camera.fov = mix(50, 46, k) + 10 * arc
    return -1
  }
  if (t < PULL_BACK) {
    const k = (t - ARRIVE) / (PULL_BACK - ARRIVE)
    const x = bezier(entranceX, nearX + 1, nearX + 0.28, nearX, k)
    place(
      seat,
      x,
      bezier(entranceZ, -11.6, nearZ - 0.14, nearZ, k),
      bezier(6.8, 1.1, 0.79, 2.39, k),
      guards.x,
      guards.z,
      1.6,
      43 + 3 * (1 - k) ** 2
    )
    return seat
  }
  const goal = overview(seat, count, camera.aspect)
  const k = (t - PULL_BACK) / (OPENING - PULL_BACK)
  const d = goal.d,
    p = pitchAt(d),
    range = Math.hypot(goal.x, goal.z)
  const top = ground(goal.x, goal.z) + 1.3
  const v = smooth(k)
  // Ease the arc itself. Easing two independent splines can whip the lens around
  // when the eye passes close to the point it is looking at.
  const tx = mix(guards.x, 0, v),
    tz = mix(DEPLOYMENT + guards.z, range, v * v)
  const arc = mix(Math.atan2(nearX - guards.x, nearZ - guards.z), 0, steadyTurn(k))
  const radius = mix(Math.hypot(nearX - guards.x, nearZ - guards.z), Math.cos(p) * d, v * v)
  const cx = tx + Math.sin(arc) * radius,
    cz = tz + Math.cos(arc) * radius
  const pos = world(seat, count, cx, cz, false)
  const h = bezier(2.39, 7.5, 44, top + Math.sin(p) * d, v) - ground(pos.x, pos.z) * v
  place(seat, cx, cz, h, tx, tz, 1.6 - 0.3 * v, 43 + 4 * v, false)
  return k < 0.54 ? seat : -2
}
