import { expect, test } from 'bun:test'
import { BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, Vector3 } from 'three'
import { sections } from '../src/world/sections'

test('scenery bounds include every corner of spanning triangles, with no duplication', () => {
  const source = new BufferGeometry()
  source.setAttribute('position', new Float32BufferAttribute([-7, 1, 2, 45, 3, 2, 7, 8, 6, 65, 12, -40], 3))
  source.setIndex([0, 1, 2, 1, 3, 2, 0, 3, 1])
  const material = new MeshBasicMaterial()
  const parts = sections(source, material, 32)
  expect(parts.length).toBe(2)
  const faces: string[] = []
  for (const { geometry } of parts) {
    expect(geometry.attributes).toBe(source.attributes)
    const data = geometry.index!.array
    for (let i = 0; i < data.length; i += 3) faces.push(data.slice(i, i + 3).join(','))
    for (const i of data) {
      const p = new Vector3().fromBufferAttribute(source.attributes.position, i)
      expect(geometry.boundingBox!.containsPoint(p)).toBe(true)
      expect(geometry.boundingSphere!.distanceToPoint(p)).toBeLessThan(1e-5)
    }
  }
  expect(faces.sort()).toEqual(['0,1,2', '0,3,1', '1,3,2'])
  const [mirror] = sections(source, material, 32, 3, 6, true)
  expect(Array.from(mirror.geometry.index!.array)).toEqual([1, 3, 2])
  expect(mirror.geometry.boundingBox!.max.y).toBeLessThan(0)
})
