import { clamp, type Point } from './shared'

// One channel running downhill to the east. Each control is x, centre z,
// half width and dz/dx. Broad, quiet reaches alternate with narrow bends.
const bends = [
  [-760, -171, 24, 0],
  [-548, -113, 19, 0.68],
  [-422, -54, 16, 0.04],
  [-304, -67, 14, 0.15],
  [-235, -48, 16, 0],
  [-154, -82, 21, 0],
  [-85, -60, 25, 0.68],
  [-16, 23, 19, 0.86],
  [43, 52, 14, 0.06],
  [93, 50, 18, 0.13],
  [151, 109, 23, 1.43],
  [224, 183, 18, 0.28],
  [292, 196, 24, 0],
  [367, 162, 30, -0.46],
  [480, 155, 48, 0.12],
  [760, 203, 82, 0],
]
export const crossings = [-154, 76] as const
export const fords = [-306, 4, 265] as const
export const span = 9
export const waterLevel = (x: number) => 1.25 - 0.006 * x

// Evaluate the splines once, to keep physics and the renderer on the same
// bank with only two lookups per sample. Includes both approaches to each bridge.
const bank = new Float32Array(1521)
const size = new Float32Array(bank.length)
for (let i = 1; i < bends.length; i++) {
  const [x0, z0, w0, m0] = bends[i - 1]
  const [x1, z1, w1, m1] = bends[i]
  const dx = x1 - x0
  for (let x = x0; x <= x1; x++) {
    const t = (x - x0) / dx,
      s = t * t * (3 - 2 * t)
    bank[x + 760] = z0 + (z1 - z0) * s + dx * t * (1 - t) * ((1 - t) * m0 - t * m1)
    size[x + 760] = w0 + (w1 - w0) * s + 1.28 * Math.sin(x * 0.095) + 0.64 * Math.cos(x * 0.203)
  }
}
function interpolate(a: Float32Array, x: number) {
  const k = clamp(x + 760, 0, 1519.999),
    i = k | 0
  return a[i] + (a[i + 1] - a[i]) * (k - i)
}
export const channel = (x: number) => interpolate(bank, x)
export const breadth = (x: number) => interpolate(size, x)
export const shore = (x: number, z: number) => Math.abs(z - channel(x)) - breadth(x)
export const bridgeOffset = (x: number) => Math.min(Math.abs(x - crossings[0]), Math.abs(x - crossings[1]))
export function ford(x: number) {
  return Math.max(
    0,
    1 - Math.abs(x - fords[1]) / 30,
    1 - Math.abs(x - fords[0]) / 17,
    1 - Math.abs(x - fords[2]) / 20
  )
}
// The river can be crossed anywhere. Stepping into deeper water slows
// the march, with full speed across the stone decks and the shallowest gravel.
export function riverSpeed(x: number, z: number) {
  if (z < -112 || z > 242 || bridgeOffset(x) <= span) return 1
  return 1 - 0.28 * clamp(-shore(x, z) * 0.16, 0, 1) * (1 - ford(x))
}

// A march whose straight line already passes through a bridge uses its
// approaches. Orders across open water keep their exact original route.
export function bridgeRoute(from: Point, to: Point) {
  const dz = to.z - from.z
  if (Math.abs(dz) < 6 || Math.abs(to.x - from.x) > Math.abs(dz) * 0.78) return
  const sign = Math.sign(dz)
  for (const x of crossings) {
    const z = channel(x)
    const approach = (z - from.z) * sign
    const beyond = (to.z - z) * sign
    if (approach < -23 || beyond < -26) continue
    const offset = from.x + (to.x - from.x) * clamp(approach / Math.abs(dz), 0, 1) - x
    if (Math.abs(offset) > span) continue
    const path: Point[] = []
    if (approach > 60 && Math.abs(from.x - x) > 0.3) path.push({ x, z: z - sign * Math.min(78, approach - 4) })
    if (beyond > 34 && Math.abs(to.x - x) > 0.3) path.push({ x, z: z + sign * Math.min(54, beyond - 5) })
    if (path.length) return path
  }
}
