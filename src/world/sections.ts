import * as T from 'three'

export class Section extends T.Mesh {
  constructor(geometry: T.BufferGeometry, material: T.Material) {
    super(geometry, material)
    this.matrixAutoUpdate = false
  }
}

// The valley never moves. Give the renderer independent bounds for each
// stretch of river or neighbourhood, without copying its vertex attributes.
// A triangle lives in exactly one section, even if it spans several cells.
export function sections(
  source: T.BufferGeometry,
  material: T.Material,
  size: number,
  start = 0,
  end = source.index!.count,
  reflect = false
) {
  const cells = new Map<number, { bounds: T.Box3; indices: number[] }>()
  const positions = source.attributes.position
  const index = source.index!.array
  const p = new T.Vector3()
  for (let i = start; i < end; i += 3) {
    p.fromBufferAttribute(positions, index[i])
    const key = Math.floor(p.x / size) + 4096 * Math.floor(p.z / size)
    let cell = cells.get(key)
    if (!cell) cells.set(key, (cell = { bounds: new T.Box3(), indices: [] }))
    for (let j = i; j < i + 3; j++) {
      const a = index[j]
      if (j !== i) p.fromBufferAttribute(positions, a)
      if (reflect) {
        // Match the mirror shader, including the channel's eastward slope.
        const d = (2 * (p.y + 0.006 * p.x - 1.25)) / 1.000036
        p.x -= 0.006 * d
        p.y -= d
      }
      cell.bounds.expandByPoint(p)
      cell.indices.push(a)
    }
  }
  return Array.from(cells.values(), ({ bounds, indices }) => {
    const geometry = new T.BufferGeometry()
    geometry.attributes = source.attributes
    geometry.setIndex(indices)
    geometry.boundingBox = bounds
    geometry.boundingSphere = bounds.getBoundingSphere(new T.Sphere())
    return new Section(geometry, material)
  })
}
