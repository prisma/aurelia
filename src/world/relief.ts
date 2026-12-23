import { clamp, RADIUS } from '../game/shared'
import { bridgeOffset, channel, crossings, ford, shore, span, waterLevel } from '../game/river'

export function smooth(x: number) {
  x = clamp(x, 0, 1)
  return x * x * (3 - 2 * x)
}
export function hill(x: number, z: number, w: number) {
  return Math.exp(-(x * x + z * z) / (w * w))
}
export function deckHeight(z: number, x: number) {
  const offset = Math.abs(z - channel(x < 0 ? crossings[0] : crossings[1]))
  return waterLevel(x) + 3.18 - 0.85 * smooth((offset - 20) / 14)
}

function height(x: number, z: number, deck = true) {
  const r = Math.hypot(x, z)
  const small = 0.32 * Math.sin(x * 0.102 + z * 0.05) + 0.24 * Math.cos(z * 0.14 - x * 0.035)
  const rolls =
    1.76 * Math.sin(x * 0.027 + z * 0.013) +
    2.06 * Math.cos(z * 0.036 - x * 0.009) +
    1.12 * Math.sin((x + z) * 0.047)
  // Leave the assembly grounds relatively level. Crests and low saddles
  // fall away toward a broad floodplain in the centre of the valley.
  let h = 7.6 + rolls + small
  if (r < 286) {
    const ridges =
      12 * hill(x + 134, z - 9, 65) +
      7 * hill(x - 124, z + 45, 60) +
      16 * hill(x + 195, z + 146, 72) +
      12 * hill(x - 176, z + 172, 65) +
      10 * hill(x + 125, z - 164, 51) +
      7 * hill(x - 84, z - 211, 52)
    h += ridges * smooth((286 - r) / 78)
  }
  if (r > 333) {
    const waves =
      6 * Math.sin(x * 0.04 + z * 0.011) + 8 * Math.cos(z * 0.027 - x * 0.007) + 3 * Math.cos(x * 0.103)
    const foot = smooth((r - 333) / 149)
    h +=
      foot * (17 + waves + 13 * Math.sin(x * 0.024 + z * 0.018)) +
      smooth((r - 365) / 90) *
        (70 * hill(x + 218, z + 479, 92) +
          34 * hill(x - 249, z + 434, 91) +
          24 * hill(x - 468, z + 84, 93) +
          30 * hill(x + 396, z - 258, 98) +
          31 * hill(x - 149, z - 497, 110))
    const high = smooth((r - 487) / 193)
    const crag =
      Math.abs(Math.sin(x * 0.019 + z * 0.008) + 0.52 * Math.cos(z * 0.027 + x * 0.022)) +
      0.37 * Math.abs(Math.sin(x * 0.042 - z * 0.053)) +
      0.21 * Math.sin(x * 0.133 + z * 0.087)
    h += high * (5 + 23 * crag + waves * 1.15 + 17 * Math.cos((z - x) * 0.007)) - smooth((r - 703) / 231) * 182
  }
  if (x > 393 && x < 580 && z < 12 && z > -184) {
    const pad = Math.hypot((x - 482) / 63, (z + 81) / 88)
    h += (39 - h) * (1 - smooth((pad - 0.75) / 0.53))
  }
  if (Math.abs(z) < 360) {
    const bank = shore(x, z)
    if (bank < 67) {
      // A shallow streambed and a strip of damp gravel roll into the fields.
      // The deck and both ramps are in the height field, so targeting, feet,
      // arrow impacts and the close camera all follow the stone surface.
      const water = waterLevel(x)
      const bed =
        water -
        (0.57 - 0.38 * ford(x)) * (1 - smooth((bank + 7) / 8)) +
        0.051 * Math.sin(0.37 * x - 0.22 * z) +
        0.38 * smooth((bank + 3) / 8)
      const s = smooth((bank + 1) / 55)
      h = bed + (Math.max(h, water + 1.1) - bed) * s
      if (deck && bridgeOffset(x) < span + 7) {
        const k = (1 - smooth((bridgeOffset(x) - span) / 7)) * (1 - smooth((bank - 10) / 34))
        h += (deckHeight(z, x) - h) * k
      }
      if (x < -467) h += smooth((-x - 467) / 18) * 39
    }
  }
  // An open, low-lying estuary on the eastern edge of the map.
  if (x > 390 && z > 12) {
    const bay = (x - 557) ** 2 / 166 ** 2 + (z - 181) ** 2 / 122 ** 2
    const weight = smooth((1.07 - bay) * 2.3) * smooth((x - 406) / 42)
    h += (waterLevel(x) - 3.2 - h) * weight
  }
  if (x > 609 && z > -45 && z < 402) {
    const headland =
      smooth((x - 623 + 7 * Math.sin(z * 0.054)) / 54) * smooth((z + 45) / 96) * smooth((402 - z) / 94)
    h += headland * (36 + 18 * Math.sin(z * 0.032) + 8 * Math.cos(z * 0.09) + 0.6 * Math.max(0, -h))
  }
  if (x < -589 && Math.abs(z) < 272) h += 57 * smooth((-x - 589) / 55) * smooth((272 - Math.abs(z)) / 78)
  return h
}

// Cache the playable surface in the same grid used to build the mesh.
// Interpolate along its actual triangle diagonal, including at the waterline.
export const gridStep = 2
export const halfGrid = RADIUS + 72
export const gridWidth = (halfGrid * 2) / gridStep + 1
export const relief = new Float32Array(gridWidth * gridWidth)
for (let row = 0; row < gridWidth; row++)
  for (let col = 0; col < gridWidth; col++)
    relief[row * gridWidth + col] = height(col * gridStep - halfGrid, row * gridStep - halfGrid)

export function ground(x: number, z: number) {
  if (Math.abs(x) >= halfGrid || Math.abs(z) >= halfGrid) return height(x, z)
  const a = (x + halfGrid) / gridStep,
    b = (z + halfGrid) / gridStep
  const col = a | 0,
    row = b | 0,
    u = a - col,
    v = b - row,
    i = row * gridWidth + col
  return u + v <= 1
    ? relief[i] * (1 - u - v) + u * relief[i + 1] + v * relief[i + gridWidth]
    : relief[i + gridWidth + 1] * (u + v - 1) + (1 - u) * relief[i + gridWidth] + (1 - v) * relief[i + 1]
}

export function surface(x: number, z: number) {
  const y = ground(x, z)
  return Math.abs(z - channel(x)) < 44 ? Math.max(y, waterLevel(x)) : y
}

// Under the stone span the water and the riverbed continue under the
// playable surface. The deck covers this cut all the way onto dry land.
export function bed(x: number, z: number) {
  if (bridgeOffset(x) < span + 8 && shore(x, z) < 13) return height(x, z, false)
  return ground(x, z)
}
