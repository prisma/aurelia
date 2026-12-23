import {
  Sculpt,
  type Ring,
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
  tunic,
  wool,
} from './sculpt'
import { horse } from './mount'
import { helmet } from './helmet'
import { arms } from './weapons'

function legs(m: Sculpt) {
  const { mounted, near, far } = m
  for (const s of [-1, 1]) {
    const part = mounted ? 0 : s
    const thigh = s * (mounted ? 0.18 : 0.102),
      x = s * (mounted ? 0.407 : 0.13)
    const z = (mounted ? 0.134 : 0.015) - s * 0.038,
      k = mounted ? 0.258 : 0
    if (far) {
      m.loft(part, leather, 4, [
        [0.012 + k, 0.068, 0.096, x, z],
        [0.437 + k, 0.084, 0.087, x, z + 0.057],
        [0.912, 0.106, 0.119, thigh, z],
      ])
      continue
    }
    m.loft(part, skin, near ? 8 : 5, [
      [0.314 + k, 0.069, 0.072, x, z],
      [0.45 + k, 0.079, 0.081, x, z + 0.05],
      [0.514 + k, 0.086, 0.098, x, z + 0.057],
      [0.852, 0.114, 0.134, thigh, z],
      [0.951, 0.119, 0.114, thigh, 0],
    ])
    const greave: Ring[] = near
      ? [
          [0.095 + k, 0.059, 0.068, x, z - 0.017],
          [0.233 + k, 0.067, 0.083, x, z - 0.021],
          [0.356 + k, 0.082, 0.094, x, z + 0.009],
          [0.427 + k, 0.081, 0.098, x, z + 0.043],
          [0.44 + k, 0.069, 0.086, x, z + 0.038],
        ]
      : [
          [0.095 + k, 0.066, 0.071, x, z],
          [0.423 + k, 0.086, 0.099, x, z + 0.036],
        ]
    m.loft(part, m.kind === 3 ? leather : m.kind === 1 ? bronze : steel, near ? 8 : 5, greave)
    m.loft(part, sandal, near ? 8 : 5, [
      [0.016 + k, 0.086, 0.158, x, z + 0.071],
      [0.087 + k, 0.09, 0.148, x, z + 0.058],
      [0.131 + k, 0.063, 0.089, x, z],
      [0.197 + k, 0.073, 0.077, x, z - 0.013],
    ])
    if (!near) continue
    m.loft(part, shadow, 8, [
      [0.002 + k, 0.085, 0.163, x, z + 0.071],
      [0.036 + k, 0.092, 0.166, x, z + 0.072],
    ])
    m.loft(part, leather, 7, [
      [0.049 + k, 0.094, 0.138, x, z + 0.067],
      [0.104 + k, 0.079, 0.111, x, z + 0.07],
    ])
    m.loft(part, brass, 8, [
      [0.183 + k, 0.078, 0.084, x, z - 0.012],
      [0.203 + k, 0.077, 0.085, x, z - 0.012],
    ])
    m.loft(part, gold, 8, [
      [0.408 + k, 0.086, 0.104, x, z + 0.04],
      [0.433 + k, 0.084, 0.104, x, z + 0.044],
    ])
    m.loft(part, sandal, 8, [
      [0.258 + k, 0.075, 0.093, x, z - 0.012],
      [0.287 + k, 0.076, 0.095, x, z - 0.009],
    ])
  }
}

function cloak(m: Sculpt) {
  const { near, far, kind, mounted } = m
  if (kind === 3) return
  // Loose side folds roll inward near the brooches, with a hem free to move in the wind.
  const width = kind === 1 ? 0.364 : 0.322
  m.surface(4, far ? dyed : wool, near ? 18 : far ? 2 : 6, near ? 6 : far ? 1 : 2, (u, v) => {
    const a = 2 * u - 1,
      fall = 1 - v
    const folds = Math.cos(9.1 * a + 0.15 + fall * 1.9) * 0.023 + Math.sin(15.6 * a + 0.8) * 0.011
    const y = 1.544 - 0.054 * a * a - fall * ((mounted ? 0.737 : kind === 1 ? 1.105 : 0.947) - 0.122 * a * a)
    const z =
      -0.203 - 0.091 * fall - 0.018 * Math.sin(3.14 * v) + 0.143 * a * a * v * v + folds * (1 + fall * 0.42)
    return [-a * (0.226 + (width - 0.226) * Math.sqrt(fall)), y, z, u, v]
  })
  if (far) return
  m.loft(0, tunic, near ? 12 : 6, [
    [1.451, 0.24, 0.18],
    [1.503, 0.234, 0.166],
    [1.541, 0.133, 0.114],
  ])
  for (const s of [-1, 1]) {
    m.oval(0, brass, s * 0.166, 1.476, 0.139, 0.048, 0.048, 0.019, near ? 8 : 4, near ? 4 : 2)
    if (near) m.oval(0, gold, s * 0.166, 1.476, 0.155, 0.026, 0.026, 0.008)
  }
}

function torso(m: Sculpt) {
  const { near, far, mounted, kind } = m
  const elite = kind === 1,
    archer = kind === 3
  const n = near ? 14 : far ? 5 : 7
  const surface = plate(kind === 0 ? 3 : elite || mounted ? 4 : 5)
  const belt = mounted ? 0.229 : 0.198
  const skirt = mounted ? 0.335 : 0.264
  m.loft(
    0,
    far ? tunic : wool,
    n,
    far
      ? [
          [0.691, skirt, 0.197],
          [1.057, belt, 0.141],
        ]
      : [
          [0.653, skirt, 0.208],
          [0.712, skirt + 0.004, 0.202],
          [0.891, belt + 0.047, 0.181],
          [1.059, belt, 0.141],
        ]
  )
  m.loft(
    0,
    surface,
    n,
    near
      ? [
          [0.974, belt, 0.146],
          [1.052, belt - 0.01, 0.142],
          [1.133, 0.178, 0.133],
          [1.213, 0.19, 0.146],
          [1.303, 0.222, 0.164],
          [1.387, 0.246, 0.173],
          [1.448, 0.247, 0.151],
          [1.495, 0.185, 0.119],
          [1.51, 0.114, 0.106],
        ]
      : [
          [0.985, belt, 0.148],
          [1.398, 0.266, 0.176],
          [1.507, 0.134, 0.116],
        ],
    true
  )
  if (!far) {
    m.loft(0, leather, n, [
      [0.959, belt + 0.021, 0.164],
      [1.034, belt + 0.011, 0.159],
    ])
    m.loft(0, brass, n, [
      [1.026, belt + 0.014, 0.162],
      [1.044, belt + 0.016, 0.161],
    ])
    if (near) {
      m.oval(0, gold, 0, 0.996, 0.163, 0.079, 0.045, 0.016, 8, 4)
      m.oval(0, leather, 0, 0.995, 0.178, 0.051, 0.028, 0.009, 7, 4)
      for (let j = -4; j <= 4; j++) {
        const a = j * 0.448,
          x = Math.sin(a),
          z = Math.cos(a)
        m.surface(0, j % 2 ? leather : sandal, 2, 2, (u, v) => {
          const theta = a + (u - 0.5) * 0.362,
            width = belt + 0.067 * (1 - v)
          return [
            Math.sin(theta) * width,
            0.7 + 0.042 * Math.abs(x) + 0.274 * v,
            Math.cos(theta) * (0.172 + 0.049 * (1 - v)),
          ]
        })
        m.oval(0, brass, x * (belt + 0.061), 0.729 + 0.045 * Math.abs(x), z * 0.222, 0.014, 0.012, 0.014, 5, 2)
      }
      if (kind === 0)
        for (const y of [1.083, 1.165, 1.247]) {
          const w = 0.195 + 0.062 * (y - 1.083)
          m.loft(0, iron, 12, [
            [y, w, 0.153],
            [y + 0.011, w + 0.002, 0.156],
          ])
        }
    }
  }
  for (const side of [-1, 1]) {
    if (far) continue
    m.loft(0, dyed, near ? 8 : 5, [
      [1.184, 0.096, 0.101, side * 0.309, 0.033],
      [1.339, 0.097, 0.116, side * 0.261, 0.018],
      [1.435, 0.083, 0.106, side * 0.222],
    ])
    const shoulder = archer ? leather : elite ? engraving : kind === 0 ? steel : bronze
    const layers = near ? 3 : 1
    for (let j = 0; j < layers; j++) {
      const u = layers === 1 ? 0.5 : j / 2,
        x = side * (0.291 - 0.083 * u),
        y = 1.265 + 0.12 * u,
        r = 0.106 + 0.014 * u
      m.loft(
        0,
        shoulder,
        near ? 9 : 5,
        [
          [y, r, 0.139, x, 0.019],
          [y + 0.072, r * 0.96, 0.131, x - 0.014 * side, 0.012],
          [y + 0.124, r * 0.717, 0.094, x - 0.043 * side, 0.007],
          [y + 0.14, 0.003, 0.004, x - 0.065 * side],
        ],
        true
      )
      if (near)
        m.loft(0, elite ? gold : brass, 9, [
          [y - 0.002, r + 0.005, 0.143, x, 0.019],
          [y + 0.013, r + 0.004, 0.142, x, 0.019],
        ])
    }
  }
}

export function soldier(kind: number, level: number) {
  const model = new Sculpt(level, kind)
  if (model.mounted) {
    horse(model)
    model.lift = 0.818
  }
  legs(model)
  torso(model)
  cloak(model)
  helmet(model)
  arms(model)
  return model.geometry()
}
