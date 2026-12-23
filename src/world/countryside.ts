import { breadth, channel, crossings } from '../game/river'
import { canvas, mapped, random } from './common'

// Roads and river are drawn from the same coordinates on the parchment
// and on the land. The road network meets both raised stone decks.
export const extent = 640
export function lineOfRiver(c: CanvasRenderingContext2D, pad = 0) {
  c.beginPath()
  for (let x = -extent; x <= extent; x += 2) c.lineTo(x, channel(x) + breadth(x) + pad)
  for (let x = extent; x >= -extent; x -= 2) c.lineTo(x, channel(x) - breadth(x) - pad)
  c.closePath()
}
export function roads(c: CanvasRenderingContext2D, map = false) {
  c.lineCap = 'round'
  c.lineJoin = 'round'
  function route(w: number, x: number, z: number, ...way: number[]) {
    c.beginPath()
    c.moveTo(x, z)
    for (let i = 0; i < way.length; i += 6)
      c.bezierCurveTo(way[i], way[i + 1], way[i + 2], way[i + 3], way[i + 4], way[i + 5])
    if (map) {
      c.lineWidth = 1.65 + w * 0.31
      c.strokeStyle = 'rgba(255,224,154,.62)'
      c.stroke()
      return
    }
    for (const [scale, a] of [
      [1.95, 0.09],
      [1.52, 0.23],
      [1.18, 0.33],
      [0.91, 0.46],
      [0.64, 0.29],
    ]) {
      c.lineWidth = w * scale
      c.strokeStyle = 'rgba(255,0,0,' + a + ')'
      c.stroke()
    }
  }
  const [west, east] = crossings
  route(
    6.8,
    -205,
    -505,
    -175,
    -374,
    -154,
    -376,
    -154,
    -266,
    -154,
    -201,
    -154,
    -182,
    west,
    -107,
    west,
    -76,
    west,
    -59,
    west,
    -24,
    -154,
    36,
    -238,
    95,
    -223,
    175,
    -211,
    245,
    -366,
    305,
    -435,
    363
  )
  route(
    7.2,
    257,
    -496,
    133,
    -345,
    -23,
    -308,
    -27,
    -188,
    -29,
    -81,
    76,
    -95,
    east,
    5,
    east,
    62,
    east,
    64,
    east,
    100,
    76,
    152,
    -15,
    211,
    -8,
    263,
    -3,
    333,
    49,
    396,
    2,
    521
  )
  route(
    5,
    -520,
    -153,
    -341,
    -104,
    -212,
    -226,
    -113,
    -227,
    -36,
    -230,
    65,
    -131,
    132,
    -157,
    261,
    -209,
    327,
    -87,
    502,
    -92
  )
  route(
    4.6,
    -508,
    105,
    -385,
    107,
    -302,
    49,
    -153,
    7,
    -68,
    -17,
    -13,
    -71,
    64,
    -34,
    136,
    3,
    190,
    54,
    252,
    87,
    294,
    109,
    347,
    10,
    485,
    -3
  )
  route(
    4.3,
    -438,
    208,
    -281,
    113,
    -150,
    114,
    -63,
    168,
    -16,
    197,
    4,
    266,
    111,
    233,
    243,
    196,
    281,
    321,
    394,
    352
  )
  route(3.7, -317, -181, -277, -103, -336, -36, -293, 58, -266, 112, -212, 155, -230, 201)
  route(3.3, -62, -40, -4, -29, 4, -6, 4, 31, 4, 137, -76, 89, -104, 147)
  route(3.8, 274, -193, 276, -37, 207, 9, 249, 132, 271, 211, 246, 268, 226, 406)
  route(3.3, -38, 211, -91, 279, -93, 384, -132, 482)
  route(3, 86, 241, 169, 297, 101, 383, 224, 492)
}

// A mosaic of grain, hay and flowering fields follows the slopes around the
// central plain. Bake the tint and furrows once, so distant rows mipmap cleanly.
export const fields = [
  // x, z, width, depth, yaw, crop
  [-365, -146, 94, 58, 0.15, 0],
  [-285, -164, 54, 49, -0.21, 1],
  [-206, -188, 65, 34, -0.09, 2],
  [-379, 9, 63, 107, 0.24, 1],
  [-254, 14, 52, 58, -0.36, 2],
  [-232, 85, 58, 26, -0.27, 0],
  [-179, 91, 35, 56, 0.19, 3],
  [-135, 95, 43, 39, 0.42, 0],
  [-109, 65, 29, 24, 0.41, 1],
  [-321, 176, 97, 31, -0.43, 3],
  [-296, 216, 78, 39, -0.35, 2],
  [-258, 247, 49, 73, 0.87, 0],
  [-156, 235, 85, 68, 0.44, 1],
  [-93, 211, 36, 40, 0.34, 0],
  [-128, 309, 53, 60, 0.15, 2],
  [-43, 360, 79, 40, 0.12, 0],
  [-178, 359, 38, 80, -0.45, 0],
  [101, 351, 67, 70, -0.59, 2],
  [181, 309, 68, 50, -0.44, 1],
  [132, 281, 56, 23, -0.45, 3],
  [181, 253, 45, 25, -0.32, 0],
  [271, 235, 76, 32, 0.31, 2],
  [337, 204, 41, 22, -0.44, 0],
  [331, 52, 61, 61, -0.43, 0],
  [267, 24, 49, 32, -0.38, 2],
  [208, -38, 68, 53, 0.34, 3],
  [150, -45, 38, 59, 0.21, 0],
  [317, -182, 63, 106, -0.28, 1],
  [228, -224, 47, 78, 0.23, 2],
  [161, -188, 73, 31, -0.15, 0],
  [133, -126, 42, 41, -0.17, 1],
  [87, -312, 61, 69, 0.41, 3],
  [133, -347, 34, 55, 0.37, 0],
  [-97, -344, 51, 68, -0.21, 0],
  [-62, -296, 39, 41, -0.19, 2],
  [-110, -274, 63, 34, -0.27, 1],
  [-237, -285, 69, 71, 0.37, 3],
  [-205, -334, 47, 28, 0.33, 0],
  [-76, -152, 56, 64, -0.26, 0],
  [-76, -106, 34, 20, -0.08, 2],
  [66, -139, 26, 70, -0.48, 3],
]
const crops = ['#d8aa51', '#558746', '#815788', '#ac803f']
export function farm(c: CanvasRenderingContext2D, map = false) {
  const rng = random(384)
  for (const [x, z, w, d, a, crop] of fields) {
    c.save()
    c.translate(x, z)
    c.rotate(a)
    c.beginPath()
    c.moveTo(-w * 0.47, -d * 0.46)
    c.quadraticCurveTo(-w * 0.04, -d * 0.37, w * 0.47, -d * (0.51 - rng() * 0.14))
    c.quadraticCurveTo(w * 0.57, d * 0.18, w * (0.54 - rng() * 0.13), d * 0.46)
    c.quadraticCurveTo(w * 0.08, d * 0.35, -w * 0.51, d * (0.53 - rng() * 0.11))
    c.closePath()
    const hue = c.createLinearGradient(-w * 0.3, -d * 0.47, w * 0.31, d * 0.4)
    hue.addColorStop(0, '#888261')
    hue.addColorStop(0.18, crops[crop])
    hue.addColorStop(0.72, crops[crop])
    hue.addColorStop(1, '#8f926f')
    c.fillStyle = hue
    c.lineWidth = 2.84
    c.strokeStyle = '#77754e'
    c.stroke()
    c.fill()
    c.clip()
    c.strokeStyle = crop === 2 ? '#452e5e' : '#453614'
    const step = crop === 2 ? 2.24 : crop === 1 ? 3.35 : 1.66
    for (let u = -w * 0.56; u < w * 0.56; u += step) {
      c.beginPath()
      c.moveTo(u, d * -0.62)
      c.quadraticCurveTo(u + 1.4, 0, u, d * 0.59)
      c.lineWidth = crop === 2 ? 1.16 : 0.56
      c.globalAlpha = (map ? 0.09 : 0.15) + 0.24 * rng()
      c.stroke()
    }
    c.restore()
  }
}
export function farms() {
  const c = canvas(2048)
  c.scale(2048 / (2 * extent), 2048 / (2 * extent))
  c.translate(extent, extent)
  c.fillStyle = '#999999'
  c.fillRect(-extent, -extent, extent * 2, extent * 2)
  farm(c)
  for (const [n, alpha] of [
    [19, 0.14],
    [11, 0.29],
    [6, 0.44],
    [2, 0.61],
  ]) {
    lineOfRiver(c, n)
    c.globalAlpha = alpha
    c.fillStyle = '#59794a'
    c.fill()
  }
  return mapped(c)
}
