import { expect, test } from 'bun:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { begin, player } from '../src/game/simulation'
import { ground } from '../src/world/common'
import { CameraMove, FollowCamera, quarry, type View } from '../src/world/follow'
import { Motion } from '../src/world/motion'

test('the following shot frames a marching cohort from behind with its opponent on the horizon', () => {
  const camera = new PerspectiveCamera(47, 1.6, 0.18, 1950)
  const lens = new CameraMove()
  const motion = new Motion()
  const follow = new FollowCamera()
  for (let n = 2; n <= 5; n++) {
    const { formations: forms } = begin(
      Array.from({ length: n }, (_, i) => player(i)),
      1
    )
    for (const f of forms) {
      const target = forms[(f.id - f.kind + 8) % forms.length]
      f.target = target.id
      f.moving = true
      if (f.kind === 4) {
        f.phase = 'flank'
        f.via = { x: -target.z, z: target.x }
      }
      follow.start(f, forms)
      const v = follow.view(f, forms, motion, 1, 1 / 60)
      lens.apply(camera, v, 1 / 60)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      expect(quarry(f, forms)).toBe(target)
      const { x, y, z } = camera.position
      expect(y - ground(x, z)).toBeGreaterThan(3)
      expect(Math.hypot(x - f.x, z - f.z)).toBeLessThan(19)
      expect((x - f.x) * (target.x - f.x) + (z - f.z) * (target.z - f.z)).toBeLessThan(0)
      const where = new Vector3(target.x, ground(target.x, target.z) + 1.7, target.z).project(camera)
      expect(Math.abs(where.x)).toBeLessThan(0.25)
      expect(Math.abs(where.y)).toBeLessThan(0.78)
      const ours = new Vector3(f.x, ground(f.x, f.z) + 1.46, f.z).project(camera)
      expect(ours.x).toBeLessThan(where.x - 0.3)
      expect(ours.y).toBeLessThan(where.y)
      expect(ours.y).toBeGreaterThan(-0.76)
    }
  }
})
test('camera movement can reverse mid-zoom, settles at the saved command view and respects reduced motion', () => {
  const camera = new PerspectiveCamera()
  const lens = new CameraMove()
  const command: View = { x: 12, y: 2, z: 132, height: 120, radius: 208, yaw: 3.12, fov: 47 }
  const close: View = { x: 30, y: 2, z: -26, height: 3, radius: 14, yaw: -3.13, fov: 44 }
  lens.apply(camera, command, 0)
  const initial = camera.position.clone()
  lens.begin('down')
  const half = lens.apply(camera, close, 0.56)
  expect(half.radius).toBeLessThan(208)
  expect(half.radius).toBeGreaterThan(14)
  expect(Math.abs(half.yaw)).toBeGreaterThan(3)
  lens.begin('up')
  const point = camera.position.clone()
  lens.apply(camera, command, 0)
  expect(point.distanceTo(camera.position)).toBeLessThan(1e-6)
  for (let i = 0; i < 65; i++) lens.apply(camera, command, 1 / 60)
  expect(camera.position.distanceTo(initial)).toBeLessThan(1e-6)
  expect(lens.moving).toBe(false)
  lens.begin('down', true)
  expect(lens.apply(camera, close, 0)).toEqual(close)
})
