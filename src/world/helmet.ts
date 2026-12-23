import {
  Sculpt,
  brass,
  bronze,
  engraving,
  face,
  gold,
  hair,
  iron,
  leather,
  sandal,
  shadow,
  skin,
  steel,
  dyed,
} from './sculpt'

function crest(m: Sculpt) {
  const { kind, near, far } = m
  const tall = kind === 1 || kind === 4
  const rise = tall ? 0.238 : 0.144,
    sweep = tall ? 0.395 : 0.262
  // A horsehair fan attached along the crown. Both sides and the curved top share the same arc.
  const arc = (u: number, v: number, side: number): [number, number, number] => {
    const a = 1.042 - u * 2.672
    const bristles = near ? 0.017 * Math.sin(u * 110.1) + 0.007 * Math.sin(u * 57.69) : 0
    const r = 0.168 + v * (rise + bristles)
    return [
      side * (0.026 + v * 0.024 + (near ? 0.004 * Math.cos(u * 51.3) : 0)),
      1.731 + Math.cos(a) * r + 0.013 * v - 0.034 * u * u,
      0.019 + Math.sin(a) * (0.198 + v * (sweep - 0.133)) - 0.054 * u * v,
    ]
  }
  const n = near ? 35 : far ? 4 : 7
  for (const s of [-1, 1]) {
    m.surface(10, far ? dyed : hair, n, 1, (u, v) => arc(u, v, s), false, s < 0)
    if (!far)
      m.surface(10, brass, near ? 10 : 5, 1, (u, v) => arc(u, v * 0.132 - 0.092, 1.17 * s), false, s < 0)
  }
  if (!far) {
    m.surface(10, hair, n, 1, (u, v) => arc(u, 1, v * 2 - 1))
    if (near)
      for (const s of [-1, 1])
        m.surface(10, hair, 33, 1, (u, v) => {
          const h = v === 1 ? 0.993 + 0.124 * Math.sin(u * 102.7 + s) : 0.67
          return arc(u, h, s * (1.05 + 0.14 * v))
        })
    for (const edge of [0, 1]) m.surface(10, hair, 1, 1, (u, v) => arc(edge, v, 2 * u - 1))
  }
}

function portrait(m: Sculpt) {
  // Orbital sockets, cheekbone, bridge, philtrum and jaw follow the landmarks in the face sheet.
  // The front panel wraps onto the sides, beneath the cheek plates of the helmet.
  const jaw = [
    [1.528, 0.061, 0.09, 0.001, 0],
    [1.552, 0.082, 0.121, 0.001, 0.074],
    [1.576, 0.089, 0.126, 0.003, 0.19],
    [1.595, 0.097, 0.124, 0.011, 0.29],
    [1.619, 0.102, 0.119, 0.033, 0.445],
    [1.644, 0.108, 0.124, 0.023, 0.55],
    [1.665, 0.11, 0.121, 0.021, 0.678],
    [1.688, 0.11, 0.109, 0.023, 0.815],
    [1.707, 0.112, 0.126, 0.008, 0.904],
    [1.735, 0.114, 0.125, 0.003, 1],
  ]
  m.surface(0, face, 14, jaw.length - 1, (u, v, j) => {
    const [y, width, z, nose, tex] = jaw[j]
    const x = u * 2 - 1
    const bridge = Math.exp(-x * x * (j === 4 ? 20 : 37))
    return [x * width, y, z - 0.067 * x * x - 0.012 * x ** 8 + nose * bridge, u, tex]
  })
}

export function helmet(m: Sculpt) {
  const { kind, near, far } = m
  const elite = kind === 1,
    archer = kind === 3
  const shell = archer ? sandal : elite || kind === 2 ? bronze : steel
  if (far) {
    m.loft(0, skin, 4, [
      [1.512, 0.084, 0.092],
      [1.727, 0.136, 0.132],
    ])
    m.loft(0, elite ? gold : iron, 5, [
      [1.689, 0.154, 0.15],
      [1.853, 0.099, 0.093],
      [1.884, 0.002, 0.003],
    ])
    if (kind === 1 || kind === 4) crest(m)
    return
  }
  if (near) {
    m.loft(0, skin, 9, [
      [1.455, 0.092, 0.097],
      [1.572, 0.085, 0.089, 0, -0.018],
      [1.63, 0.09, 0.096],
    ])
    m.loft(0, shadow, 10, [
      [1.529, 0.082, 0.075, 0, -0.024],
      [1.596, 0.121, 0.11, 0, -0.019],
      [1.732, 0.12, 0.119, 0, -0.012],
    ])
    portrait(m)
  } else
    m.loft(0, skin, 6, [
      [1.519, 0.071, 0.092],
      [1.615, 0.112, 0.139],
      [1.744, 0.118, 0.115],
    ])
  const n = near ? 16 : 8
  m.loft(
    0,
    shell,
    n,
    near
      ? [
          [1.701, 0.139, 0.154, 0, -0.014],
          [1.745, 0.144, 0.164, 0, -0.014],
          [1.793, 0.137, 0.15, 0, -0.016],
          [1.836, 0.111, 0.119, 0, -0.016],
          [1.86, 0.067, 0.08, 0, -0.016],
          [1.874, 0.002, 0.001, 0, -0.016],
        ]
      : [
          [1.692, 0.147, 0.155],
          [1.78, 0.144, 0.154],
          [1.858, 0.072, 0.081],
          [1.873, 0.001, 0.001],
        ]
  )
  if (!archer) {
    // Swept neck guard. Its rear edge flares away from the cape.
    m.surface(0, shell, near ? 12 : 5, 2, (u, v) => {
      const a = (u - 0.5) * 3.62
      const r = 0.128 + 0.047 * (1 - v) ** 3
      return [
        -Math.sin(a) * r,
        1.545 + 0.204 * v + 0.048 * (1 - v) * Math.abs(Math.sin(a)),
        -0.024 - Math.cos(a) * r * 1.28,
      ]
    })
  }
  // The front brow shades the eyes without covering them. Gold scrollwork takes the grazing sunlight.
  m.loft(0, archer ? leather : elite ? engraving : brass, n, [
    [1.711, 0.148, 0.171, 0, 0.001],
    [1.758, 0.147, 0.169, 0, -0.006],
  ])
  for (const s of [-1, 1]) {
    const fine = near ? 6 : 3
    m.surface(
      0,
      archer ? leather : shell,
      fine,
      near ? 4 : 1,
      (u, v) => {
        const a = 0.515 + u * 0.986 + 0.26 * Math.sin(v * Math.PI) + 0.238 * v ** 6
        const x = 0.142 * Math.sin(a) * s
        return [
          x,
          1.535 + v * 0.188 + 0.047 * u - 0.03 * u * v,
          0.148 * Math.cos(a) + 0.017 * v - 0.009 * u,
          u,
          v,
        ]
      },
      false,
      s < 0
    )
    if (!near) continue
    const plate = archer ? leather : gold
    m.shaft(0, plate, 5, [s * 0.072, 1.543, 0.126], [s * 0.109, 1.64, 0.109], 0.006)
    m.shaft(0, plate, 5, [s * 0.109, 1.64, 0.109], [s * 0.097, 1.71, 0.12], 0.006)
    m.oval(0, brass, s * 0.137, 1.689, 0.032, 0.016, 0.037, 0.032, 7, 4)
    m.oval(0, gold, s * 0.151, 1.689, 0.032, 0.011, 0.021, 0.019, 6, 4)
    if (!archer) {
      m.oval(0, gold, s * 0.099, 1.733, 0.129, 0.012, 0.013, 0.014, 5, 3)
      m.oval(0, brass, s * 0.121, 1.586, 0.084, 0.01, 0.014, 0.013, 5, 3)
    }
  }
  if (near) {
    m.loft(0, archer ? brass : gold, n, [
      [1.706, 0.146, 0.179, 0, 0.002],
      [1.719, 0.15, 0.18, 0, 0.002],
      [1.724, 0.147, 0.175, 0, 0.002],
    ])
    m.loft(0, archer ? brass : gold, n, [
      [1.753, 0.151, 0.166, 0, -0.005],
      [1.765, 0.149, 0.164, 0, -0.006],
    ])
    if (!archer) {
      m.surface(0, gold, 3, 12, (u, v) => {
        const a = (v - 0.5) * Math.PI
        return [(u - 0.5) * 0.038, 1.75 + 0.132 * Math.cos(a), -0.014 + 0.169 * Math.sin(a)]
      })
      m.oval(0, gold, 0, 1.739, 0.172, 0.018, 0.02, 0.008, 7, 4)
    }
  }
  if (!archer && kind !== 2) crest(m)
}
