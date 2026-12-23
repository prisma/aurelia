import {
  Sculpt,
  type XYZ,
  brass,
  bronze,
  dyed,
  engraving,
  gold,
  iron,
  leather,
  plate,
  sandal,
  shadow,
  skin,
  steel,
  wood,
} from './sculpt'

function scutum(m: Sculpt) {
  const { kind, near, far, mounted } = m
  const width = mounted ? 0.329 : kind === 2 ? 0.335 : 0.358,
    height = mounted ? 0.391 : kind === 2 ? 0.503 : 0.542
  const offX = mounted ? 0.512 : 0.149,
    offY = mounted ? 1.164 : 1.003,
    offZ = mounted ? 0.284 : 0.453
  // Continuous curvature and folded rim. The mounted shield is canted out past the shoulder of the horse.
  const point = (u: number, v: number, r: number): XYZ => {
    let x = u * 2 - 1,
      y = v * 2 - 1
    const radius = x * x + y * y
    if (mounted || kind === 2) {
      const k = mounted ? 0.48 : 0.28
      x *= Math.sqrt(1 - k * y * y)
      y *= Math.sqrt(1 - k * (2 * u - 1) ** 2)
    }
    const z = r - 0.09 * x * x + (near && r >= 0 ? 0.069 * Math.max(0, 1 - 10 * radius) ** 0.62 : 0)
    x *= width
    return [
      offX + (mounted ? 0.555 * x + 0.832 * z : x),
      offY + y * height,
      offZ + (mounted ? -0.832 * x + 0.555 * z : z),
    ]
  }
  const tile = kind === 1 ? 1 : kind === 0 ? 0 : 2
  const n = near ? 12 : far ? 2 : 4
  m.surface(3, plate(tile), n, near ? 14 : far ? 1 : 3, (u, v) => point(u, v, 0))
  if (!far) {
    m.surface(3, sandal, near ? 6 : 3, near ? 3 : 1, (u, v) => point(u, v, -0.038), false, true)
    for (const edge of [0, 1]) {
      m.surface(3, brass, near ? 6 : 3, 1, (u, v) => point(u, edge, (v - 1) * 0.04), false, !!edge)
      m.surface(3, brass, 1, near ? 5 : 1, (u, v) => point(edge, v, (u - 1) * 0.04), false, !!edge)
    }
  }
  if (!near) return
  for (const edge of [0, 1]) {
    const side = edge ? 1 : -1
    m.surface(3, gold, n, 1, (u, v) => point(u, edge - side * (v * 0.011), 0.002))
    m.surface(3, gold, 1, 6, (u, v) => point(edge - side * (u * 0.016), v, 0.002))
  }
  // Raised central boss, engraved rivets and grip
  if (!mounted) {
    m.surface(
      3,
      bronze,
      12,
      4,
      (u, v) => {
        const a = u * Math.PI * 2,
          r = 0.092 * Math.cos(v * 1.57)
        return [
          offX + Math.cos(a) * r,
          offY + 0.004 + Math.sin(a) * r,
          offZ + 0.036 + 0.061 * Math.sin(v * 1.57),
        ]
      },
      true
    )
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * i * 0.25
      m.oval(
        3,
        gold,
        offX + 0.105 * Math.cos(a),
        offY + 0.105 * Math.sin(a),
        offZ + 0.012,
        0.008,
        0.008,
        0.008,
        4,
        2
      )
    }
  }
  m.shaft(3, leather, 5, [offX - 0.145, offY, offZ - 0.054], [offX + 0.135, offY, offZ - 0.054], 0.026)
}

function sword(m: Sculpt, hand: XYZ) {
  const { near, mounted } = m
  const [x, y, z] = hand
  const tip = mounted ? 0.949 : 0.8
  const X = (t: number) => x - t * (mounted ? 0.36 : 0.219)
  const Z = (t: number) => z + t * (mounted ? 0.136 : 0.246)
  const shaft = (t: number): XYZ => [X(t), y + t, Z(t)]
  if (!m.far) {
    m.shaft(2, leather, 6, shaft(-0.108), shaft(0.1), 0.024)
    m.oval(2, brass, ...shaft(-0.118), 0.042, 0.047, 0.043, near ? 8 : 4, near ? 5 : 3)
    m.oval(2, gold, ...shaft(0.094), 0.103, 0.037, 0.052, near ? 9 : 5, near ? 4 : 3)
    if (near) {
      m.oval(2, brass, ...shaft(0.113), 0.093, 0.023, 0.049)
      m.oval(2, gold, ...shaft(0.135), 0.051, 0.012, 0.036)
    }
  }
  // A blade has four planar bevels, a waist and a long point. Keep the ridge sharp at close range.
  const sections = m.far
    ? [
        [0, 0.056],
        [tip * 0.76, 0.043],
        [tip, 0],
      ]
    : [
        [0.105, 0.048],
        [0.245, 0.046],
        [tip * 0.54, 0.034],
        [tip * 0.77, 0.044],
        [tip, 0],
      ]
  for (let i = 0; i < 4; i++) {
    m.surface(2, i % 2 ? iron : steel, 1, sections.length - 1, (u, v, j) => {
      const [t, w] = sections[j],
        a = (u + i) * Math.PI * 0.5
      return [X(t) + w * Math.sin(a), y + t, Z(t) + w * 0.37 * Math.cos(a)]
    })
  }
}

function spear(m: Sculpt, hand: XYZ) {
  const { near, far } = m
  const [x, y, z] = hand
  const pos = (h: number): XYZ => [x - 0.053 * (h - y), h, z + 0.133 * (h - y)]
  m.shaft(11, wood, near ? 7 : 4, pos(0.168), pos(2.962), far ? 0.033 : 0.021)
  if (!far) {
    m.shaft(11, brass, 6, pos(2.815), pos(2.977), 0.026)
    m.shaft(11, iron, 5, pos(0.105), pos(0.327), 0.002, 0.026)
    m.shaft(11, leather, 5, pos(y - 0.178), pos(y + 0.134), 0.026)
  }
  const rings = [
    [2.928, 0.024],
    [3.023, 0.063],
    [3.297, 0.001],
  ]
  m.loft(
    11,
    iron,
    4,
    rings.map(([h, r]) => [h, r, r * 0.49, pos(h)[0], pos(h)[2]])
  )
}

function bow(m: Sculpt) {
  const { near, far } = m
  const points: XYZ[] = [
    [0.258, 0.483, 0.371],
    [0.222, 0.642, 0.412],
    [0.19, 0.81, 0.56],
    [0.159, 1.056, 0.613],
    [0.131, 1.291, 0.554],
    [0.092, 1.513, 0.62],
    [0.05, 1.769, 0.569],
    [0.02, 1.96, 0.416],
    [-0.002, 2.084, 0.394],
  ]
  const stride = far ? 2 : 1
  for (let i = stride; i < points.length; i += stride)
    m.shaft(12, i === 4 || i === 5 ? leather : wood, near ? 6 : 3, points[i - stride], points[i], 0.021, 0.016)
  if (far) return
  for (const end of [points[0], points.at(-1)!]) {
    m.shaft(14, brass, 3, end, [-0.12, 1.278, 0.229], 0.0035)
    if (near) m.oval(12, gold, ...end, 0.022, 0.028, 0.024, 5, 3)
  }
  m.shaft(14, wood, 4, [-0.123, 1.274, 0.218], [0.095, 1.301, 0.754], 0.0085)
  m.shaft(14, iron, 4, [0.095, 1.301, 0.754], [0.116, 1.303, 0.811], 0.024, 0.002)
  // Slung quiver with a brass lip and individually feathered shafts.
  m.shaft(0, leather, 8, [0.151, 0.978, -0.197], [-0.174, 1.565, -0.208], 0.076, 0.114)
  m.shaft(0, brass, 8, [-0.157, 1.523, -0.208], [-0.176, 1.571, -0.208], 0.12)
  for (let j = 0; j < (near ? 7 : 3); j++) {
    const x = -0.207 + 0.054 * Math.cos(j * 2.41),
      y = 1.835 + 0.041 * Math.sin(j * 54.4),
      z = -0.201 + 0.055 * Math.sin(j * 2.41)
    m.shaft(0, wood, 3, [x + 0.113, 1.484, z], [x - 0.058, y, z], 0.009)
    m.shaft(0, dyed, 4, [x, y - 0.121, z], [x - 0.058, y, z], 0.013, 0.026)
  }
}

export function arms(m: Sculpt) {
  const { kind, near, far, mounted } = m
  const archer = kind === 3,
    pikeman = kind === 2
  for (const s of [-1, 1]) {
    const right = s === -1
    const part = archer ? (right ? 13 : 12) : right ? (pikeman ? 11 : 2) : 3
    const hand: XYZ = archer
      ? right
        ? [-0.12, 1.279, 0.226]
        : [0.132, 1.294, 0.552]
      : right
        ? [mounted ? -0.459 : pikeman ? -0.385 : -0.363, pikeman ? 1.238 : 1.122, mounted ? 0.436 : 0.327]
        : mounted
          ? [0.44, 1.174, 0.221]
          : [0.158, 1.026, 0.364]
    const elbow: XYZ =
      archer && !right
        ? [0.237, 1.318, 0.309]
        : [s * (mounted ? 0.413 : 0.329), 1.112, archer && !right ? 0.173 : 0.05]
    const shoulder: XYZ = [s * 0.231, 1.426, 0.005]
    // In the sword and spear arm the shoulder, elbow and wrist each have
    // a separate pivot. Keep the fingers attached to the weapon's grip.
    const articulated = right && !archer
    const upper = articulated ? (pikeman ? 19 : 17) : part
    const lower = articulated ? upper + 1 : part
    if (!far) {
      m.shaft(upper, skin, near ? 8 : 5, elbow, shoulder, 0.069, 0.094)
      m.shaft(lower, skin, near ? 8 : 5, elbow, hand, 0.076, 0.051)
      m.oval(upper, skin, ...elbow, 0.073, 0.081, 0.076, near ? 7 : 4, near ? 4 : 2)
      if (near) {
        const at = (t: number): XYZ => [0, 1, 2].map((i) => elbow[i] * (1 - t) + hand[i] * t) as XYZ
        m.shaft(lower, kind === 1 ? engraving : leather, 8, at(0.215), at(0.799), 0.078, 0.057)
        for (const f of [0.239, 0.75]) m.shaft(lower, gold, 8, at(f), at(f + 0.048), 0.092 - 0.042 * f)
        m.oval(part, sandal, ...hand, 0.064, 0.071, 0.072, 7, 5)
        for (let i = 0; i < 4; i++) {
          m.oval(
            part,
            skin,
            hand[0] - s * 0.013,
            hand[1] - 0.038 + i * 0.024,
            hand[2] + 0.039,
            0.048,
            0.016,
            0.039,
            5,
            3
          )
        }
        m.oval(part, skin, hand[0] - s * 0.047, hand[1] + 0.037, hand[2] + 0.019, 0.027, 0.032, 0.046)
      }
    } else if (right || archer) {
      m.shaft(articulated ? (pikeman ? 22 : 21) : part, skin, 3, shoulder, hand, 0.091, 0.053)
    }
    if (right) {
      if (archer) bow(m)
      else if (pikeman) spear(m, hand)
      else sword(m, hand)
    } else if (!archer) scutum(m)
  }
}
