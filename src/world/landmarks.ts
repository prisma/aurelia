import * as T from 'three'
import { ground, random } from './common'
import { waterLevel } from '../game/river'

export type Build = (
  shape: T.BufferGeometry,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tone?: number,
  yaw?: number,
  roll?: number,
  pitch?: number,
  finish?: boolean | number
) => void

// Arch cuts run all the way through each section. Reuse the same indexed
// form for the arcades, the bridges and the gateways of the upper town.
export function arch(open: number, rise: number) {
  const outline = new T.Shape()
  outline.moveTo(-0.5, 0)
  outline.lineTo(-open, 0)
  for (let i = 0; i <= 14; i++) {
    const t = (i * Math.PI) / 14
    outline.lineTo(-open * Math.cos(t), rise * Math.sin(t))
  }
  outline.lineTo(0.5, 0)
  outline.lineTo(0.5, 1)
  outline.lineTo(-0.5, 1)
  outline.closePath()
  return new T.ExtrudeGeometry(outline, { bevelEnabled: false, depth: 1 }).translate(0, 0, -0.5)
}

const cube = new T.BoxGeometry(),
  round = new T.CylinderGeometry(0.49, 0.5, 1, 10)
const ivory = 0xf4dfaf,
  red = 0xb32818,
  wood = 0x714223,
  brass = 0xedb755
const harbourStone = 0x928076
const hull = new T.SphereGeometry(0.5, 12, 8)
const arcade = arch(0.334, 0.836)
const mast = new T.CylinderGeometry(0.25, 0.52, 1, 6)

function arena(build: Build) {
  const x = 482,
    z = -81,
    y = 42,
    rx = 38,
    rz = 49,
    bays = 36
  const ring = new T.CylinderGeometry(0.5, 0.5, 1, bays)
  build(ring, x, y - 15, z, rx * 2.19, 30, rz * 2.18, 0.73)
  for (let i = 0; i < 3; i++)
    build(ring, x, y + 0.61 * i, z, rx * 2.18 - i * 1.3, 0.72, rz * 2.17 - i * 1.3, 0.91 + i * 0.04)
  for (let i = 0; i < bays; i++) {
    const a = (2 * Math.PI * i) / bays,
      s = Math.sin(a),
      c = Math.cos(a)
    const yaw = Math.atan2(s * rz, c * rx)
    const width = (Math.hypot(rx * c, rz * s) * Math.PI * 2) / bays
    const px = x + rx * s,
      pz = z + rz * c
    const start = a - Math.PI / bays
    const ax = x + rx * Math.sin(start),
      az = z + rz * Math.cos(start)
    const rim = (k: number) => [x + s * (rx + k), z + c * (rz + k)]
    for (let j = 0; j < 3; j++) {
      const h = y + 1.6 + j * 8.9
      const [sx, sz] = rim(-4.8)
      build(cube, sx, h + 4, sz, width, 8.91, 1.2, 0.365, yaw)
      build(arcade, px, h, pz, width * 1.015, 8.42, 2.4, 1.03 - 0.04 * j, yaw)
      build(round, ax, h + 3.91, az, 3.28, 8.14, 3.28, 1.08, yaw)
      build(cube, ax, h + 7.73, az, 3.55, 0.69, 3.55, 0.95, yaw)
      build(cube, px, h + 8.46, pz, width * 1.09, 1.05, 3.8, 1.05, yaw)
    }
    // Recessed rows descend to the sand. Poles and folded red awnings
    // break the silhouette of the upper walkway.
    for (let j = 0; j < 8; j++) {
      const [sx, sz] = rim(-5.9 - j * 2.17)
      build(
        cube,
        sx,
        y + 12.7 - j * 1.48,
        sz,
        width * (1 - j * 0.043),
        23 - j * 2.38,
        2.64,
        0.89 + 0.08 * (j % 2),
        yaw
      )
    }
    build(cube, px, y + 30, pz, width * 1.025, 3.6, 2.3, 0.85, yaw)
    build(cube, px, y + 32, pz, width * 1.049, 0.65, 2.93, 1.14, yaw)
    build(mast, ax, y + 34.4, az, 0.35, 9, 0.35, 0.91, 0, 0, 0, wood)
    if (i % 9 < 6) {
      const [sx, sz] = rim(-7)
      build(cube, sx, y + 33.4, sz, width * 0.96, 0.16, 14.1, 1, yaw, 0, -0.28, i % 2 ? 0xd05433 : ivory)
    }
    if (i % 3 === 0) {
      const [sx, sz] = rim(1.32)
      build(cube, sx, y + 23.28, sz, 2.9, 7.75, 0.15, 1, yaw, 0, 0, red)
      build(cube, sx, y + 20.15, sz, 2.97, 0.39, 0.21, 1, yaw, 0, 0, brass)
    }
  }
  build(ring, x, y + 1.86, z, 37, 0.51, 58, 1, 0, 0, 0, 0xcfa768)
}

function ship(build: Build, x: number, z: number, yaw: number, s: number, colour: number) {
  const cx = Math.cos(yaw),
    sz = Math.sin(yaw),
    base = waterLevel(x)
  const local = (
    shape: T.BufferGeometry,
    a: number,
    h: number,
    b: number,
    w: number,
    dy: number,
    d: number,
    tint: number,
    roll = 0,
    pitch = 0
  ) =>
    build(
      shape,
      x + (a * cx + b * sz) * s,
      base + h * s,
      z + (b * cx - a * sz) * s,
      w * s,
      dy * s,
      d * s,
      1,
      yaw,
      roll,
      pitch,
      tint
    )
  local(hull, 0, 0.62, 0, 7.4, 3.5, 30, wood)
  local(hull, 0, 1.69, 0, 7, 2.13, 29, red)
  local(hull, 0, 2.04, 0, 6.9, 1.6, 28, 0xb89056)
  for (let end of [-1, 1]) {
    local(cube, 0, 2.1, 13.7 * end, 1.43, 5.4, 1.86, wood, 0, 0.51 * end)
    local(cube, 0, 4.28, 14.88 * end, 1.39, 0.43, 1.74, brass)
  }
  local(mast, 0, 10, 0, 0.62, 19, 0.62, wood)
  local(cube, 0, 17.1, 0, 15, 0.32, 0.32, wood)
  for (let j = 0; j < 7; j++) {
    const t = (j + 0.5) / 7
    const a = Math.sin(t * Math.PI)
    local(cube, 0, 17 - t * 10, a * 1.92, 12 + t, 1.8, 0.18, colour, 0, -0.53 * Math.cos(t * Math.PI))
    for (const dx of [-1, 1])
      local(
        cube,
        dx * 5.3,
        17 - t * 10,
        a * 1.92,
        0.68,
        1.82,
        0.31,
        colour === ivory ? red : ivory,
        0,
        -0.53 * Math.cos(t * Math.PI)
      )
  }
  local(cube, 1.78, 18.83, 0, 3.92, 0.97, 0.11, red)
  for (const side of [-1, 1])
    for (let i = -4; i <= 4; i++) local(cube, side * 4.4, 1.04, i * 1.7, 4.7, 0.127, 0.151, wood, -side * 0.32)
}
export function port(build: Build) {
  for (const [x, z, a, s, k] of [
    [491, 179, -0.93, 1.13, ivory],
    [552, 211, 0.36, 1.4, red],
    [608, 155, -0.25, 1.22, ivory],
    [519, 145, 2.3, 0.76, ivory],
    [652, 233, -1.42, 1, red],
  ])
    ship(build, x, z, a, s, k)
  // Two square harbour beacons and stone quays on the far shore.
  for (const [x, z] of [
    [554, 93],
    [591, 262],
  ]) {
    const y = waterLevel(x)
    build(cube, x, y + 0.49, z, 45, 2.45, 15, 0.78, 0.17)
    for (let i = 0; i < 3; i++) {
      build(cube, x, y + 6.83 + 10 * i, z, 13 - 2 * i, 10, 13 - 2 * i, 0.93)
      build(cube, x, y + 11.85 + 10 * i, z, 14 - 2 * i, 0.89, 14 - 2 * i, 1.04)
      build(cube, x, y + 7.84 + 10 * i, z + (z < 180 ? 1 : -1) * (6.56 - i), 1.65, 3.84, 0.35, 0.24)
    }
    for (let i = 0; i < 6; i++)
      build(
        round,
        x + Math.sin((i * Math.PI) / 3) * 3.66,
        y + 35.5,
        z + Math.cos((i * Math.PI) / 3) * 3.66,
        1.02,
        7.3,
        1.02,
        1
      )
    build(mast, x, y + 40.5, z, 11.4, 3.88, 11.4, 1, 0, 0, 0, true)
    build(hull, x, y + 35.3, z, 4.33, 5, 4.33, 1.7, 0, 0, 0, brass)
    for (let i = -2; i <= 2; i++) {
      const a = x + i * 9
      build(cube, a, y + 0.65, z + (z < 180 ? 13 : -13), 3.8, 1.8, 22, 0.9, 0, 0, 0, wood)
      build(round, a, y + 0.11, z + (z < 180 ? 24 : -24), 1.1, 5, 1.1, 0.85, 0, 0, 0, harbourStone)
    }
  }
}

function camp(build: Build) {
  const rng = random(291)
  const roof = new T.CylinderGeometry(0.07, 0.72, 1, 4).rotateY(Math.PI / 4)
  for (let i = -6; i <= 6; i++)
    for (let j = -3; j <= 3; j++) {
      if (!i || !j) continue
      const x = -281 + 8.1 * i - 5.3 * j,
        z = 376 + 7.47 * j + 5.73 * i
      const y = ground(x, z)
      const big = i % 5 === 0
      const dye = big ? 0x972216 : rng() < 0.5 ? 0xe6c493 : 0xc69b6d
      const s = big ? 7.2 : 5.83
      build(cube, x, y - 0.24, z, s, 4.32, s, 0.83, -0.61, 0, 0, dye)
      build(roof, x, y + 3.07, z, s + 1.06, 2.91, s + 1.06, 1, -0.61, 0, 0, dye)
      build(cube, x + s * 0.293, y + 0.86, z - s * 0.42, 1.62, 2.01, 0.15, 0.8, -0.61, 0, 0, 0x352516)
      if (big) {
        build(round, x, y + 4, z, 0.18, 9.5, 0.18, 1, 0, 0, 0, wood)
        build(cube, x + 1.63, y + 7.79, z, 3.23, 1.6, 0.094, 1, 0, 0, 0, red)
      }
    }
  for (let i = -8; i <= 8; i++) {
    const x = -254 + 7.74 * i,
      z = 341 + 5.61 * i,
      y = ground(x, z)
    build(cube, x, y - 0.39, z, 9.75, 4.8, 1.38, 0.92, -0.62, 0, 0, wood)
    if (i % 4 === 0) {
      build(cube, x, y + 2.6, z, 6.74, 11.92, 6.74, 0.86, -0.62, 0, 0, wood)
      build(roof, x, y + 10.31, z, 9.2, 4.82, 9.2, 0.83, -0.62, 0, 0, true)
    }
  }
}

function walls(build: Build) {
  for (let i = 0; i < 28; i++) {
    const a = -0.92 + i * 0.028,
      x = 447 * Math.sin(a),
      z = -447 * Math.cos(a)
    const y = ground(x, z)
    build(cube, x, y - 2, z, 12.98, 23, 3.66, 0.78, -a)
    if (i % 3 === 0) {
      build(round, x, y + 1, z, 10.4, 27.5, 10.4, 0.93)
      build(round, x, y + 14, z, 11.71, 2.3, 11.71, 0.98)
      for (let j = 0; j < 9; j++) {
        const t = (j * Math.PI * 2) / 9
        build(cube, x + 4.66 * Math.sin(t), y + 16, z + 4.66 * Math.cos(t), 2.13, 2, 1.69, 0.93, t)
      }
    }
    for (let j = -2; j <= 2; j++) {
      build(cube, x + j * 2.56 * Math.cos(a), y + 10, z + j * 2.56 * Math.sin(a), 1.22, 1.73, 3.5, 0.91, -a)
    }
  }
}

export function landmarks(build: Build) {
  arena(build)
  camp(build)
  walls(build)
}
