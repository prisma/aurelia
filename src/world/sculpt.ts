import * as T from 'three'

export type XYZ = [number, number, number]
export type Ring = [height: number, width: number, depth: number, x?: number, z?: number]
export type Surface = (
  u: number,
  v: number,
  row: number,
  column: number
) => XYZ | [number, number, number, number, number]
export type Paint = { color: number; gloss: number; tile: number }
export const pigment = (color: number, gloss = 0, tile = -1): Paint => ({ color, gloss, tile })
export const iron = pigment(0xb7b9c0, 0.8)
export const steel = pigment(0xffffff, 0.68, 11)
export const bronze = pigment(0xffffff, 0.7, 9)
export const engraving = pigment(0xffffff, 0.68, 10)
export const gold = pigment(0xe6ad54, 0.85)
export const brass = pigment(0xae773c, 0.71)
export const leather = pigment(0x643623, 0.063)
export const sandal = pigment(0x452416, 0.05)
export const wood = pigment(0x804a2b, 0.08)
export const shadow = pigment(0x25191a)
export const skin = pigment(0xcf895f, 0.038)
export const face = pigment(0xfff6e9, 0.04, 6)
export const wool = pigment(0xfff1eb, 0, 12)
export const hair = pigment(0xffffff, 0.02, 13)
export const fur = pigment(0xffffff, 0.055, 14)
export const dyed = pigment(0xffffff, 0, -2)
export const tunic = pigment(0xc4a9a9, 0, -2)
export const plate = (tile: number) => pigment(0xffffff, tile < 3 ? 0.23 : 0.53, tile)

// A small indexed surface builder for the instanced figures. Coordinates are in metres, facing +Z.
// Separate grids preserve sharp edges. Normals across the longitudinal seam of a loft are welded.
export class Sculpt {
  private vertices: number[] = []
  private attributes: number[] = []
  private colors: number[] = []
  private coords: number[] = []
  private triangles: number[] = []
  private seams: number[] = []
  lift = 0
  constructor(
    readonly level: number,
    readonly kind: number
  ) {}
  get near() {
    return this.level === 0
  }
  get far() {
    return this.level === 2
  }
  get mounted() {
    return this.kind === 4
  }
  surface(
    part: number,
    material: Paint,
    columns: number,
    rows: number,
    point: Surface,
    loop = false,
    reverse = false
  ) {
    const start = this.vertices.length / 3
    const { color, gloss, tile } = material
    for (let j = 0; j <= rows; j++) {
      const v = j / rows
      const edge = start + j * (columns + 1)
      if (loop) this.seams.push(edge, edge + columns)
      for (let i = 0; i <= columns; i++) {
        const u = i / columns
        const p = point(u, v, j, i)
        this.vertices.push(p[0], p[1] + this.lift, p[2])
        this.attributes.push(part, tile)
        this.coords.push(p[3] ?? u, p[4] ?? v)
        this.colors.push((color >>> 16) & 255, (color >>> 8) & 255, color & 255, Math.round(gloss * 255))
        if (j === rows || i === columns) continue
        const a = edge + i,
          b = a + columns + 1
        if (reverse) this.triangles.push(a, b, a + 1, b, b + 1, a + 1)
        else this.triangles.push(a, a + 1, b, b, a + 1, b + 1)
      }
    }
  }
  loft(part: number, material: Paint, n: number, rings: Ring[], planar = false) {
    this.surface(
      part,
      material,
      n,
      rings.length - 1,
      (u, v, j) => {
        const [height, rx, rz, x = 0, z = 0] = rings[j]
        const a = (u - 0.5) * Math.PI * 2
        return [x + Math.sin(a) * rx, height, z + Math.cos(a) * rz, planar ? 0.5 + 0.495 * Math.sin(a) : u, v]
      },
      true
    )
  }
  // A circular section swept along an arbitrary axis. The basis rotation is computed just once per part.
  shaft(part: number, material: Paint, n: number, a: XYZ, b: XYZ, r1: number, r2 = r1) {
    const base = new T.Vector3(...a),
      d = new T.Vector3(...b).sub(base)
    const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())
    const p = new T.Vector3()
    this.surface(
      part,
      material,
      n,
      1,
      (u, v) => {
        const radius = v ? r2 : r1
        const theta = (u - 0.5) * 2 * Math.PI
        p.set(radius * Math.sin(theta), 0, radius * Math.cos(theta)).applyQuaternion(rotation)
        p.add(base).addScaledVector(d, v)
        return [p.x, p.y, p.z]
      },
      true
    )
  }
  oval(
    part: number,
    mat: Paint,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    n = 6,
    rows = 4
  ) {
    this.surface(
      part,
      mat,
      n,
      rows,
      (u, v) => {
        const angle = (u - 0.5) * 2 * Math.PI,
          t = (v - 0.5) * Math.PI,
          r = Math.max(0.0001, Math.cos(t))
        return [x + Math.sin(angle) * r * w, y + Math.sin(t) * h, z + Math.cos(angle) * r * d]
      },
      true
    )
  }
  geometry() {
    const g = new T.InstancedBufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3))
    g.setAttribute('base', new T.Uint8BufferAttribute(this.colors, 4, true))
    g.setAttribute('rig', new T.Float32BufferAttribute(this.attributes, 2))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.coords, 2))
    g.setIndex(this.triangles)
    g.computeVertexNormals()
    const norm = g.getAttribute('normal'),
      a = new T.Vector3(),
      b = new T.Vector3()
    for (let i = 0; i < this.seams.length; i += 2) {
      const left = this.seams[i],
        right = this.seams[i + 1]
      a.fromBufferAttribute(norm, left).add(b.fromBufferAttribute(norm, right)).normalize()
      norm.setXYZ(left, a.x, a.y, a.z)
      norm.setXYZ(right, a.x, a.y, a.z)
    }
    return g
  }
}
