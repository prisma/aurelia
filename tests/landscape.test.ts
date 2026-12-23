import { expect, test } from 'bun:test'
import { Mesh, PerspectiveCamera, type FramebufferTexture, type WebGLRenderer } from 'three'
import { Landscape } from '../src/world/landscape'

test('ground colour is reused only at the same settled camera, with fresh depth', () => {
  const sky = new Mesh()
  const land = new Landscape(sky)
  const camera = new PerspectiveCamera()
  const copies: FramebufferTexture[] = []
  const renderer = {
    domElement: { width: 3265, height: 1837 },
    render() {},
    copyFramebufferToTexture: (t: FramebufferTexture) => copies.push(t),
  }
  function draw(allow = true) {
    camera.updateMatrixWorld()
    camera.updateProjectionMatrix()
    land.draw(renderer as unknown as WebGLRenderer, camera, allow)
  }
  for (let i = 0; i < 12; i++) draw(false)
  expect(copies).toHaveLength(0)
  for (let i = 0; i < 7; i++) draw()
  expect(copies).toHaveLength(0)
  for (let i = 0; i < 3; i++) draw()
  expect(copies).toHaveLength(1)
  expect(sky.visible).toBe(false)
  expect(land.scene.overrideMaterial?.depthWrite).toBe(true)
  expect(land.scene.overrideMaterial?.colorWrite).toBe(false)

  camera.position.x++
  draw()
  expect(sky.visible).toBe(true)
  expect(land.scene.overrideMaterial).toBeNull()
  for (let i = 0; i < 10; i++) draw()
  expect(copies).toHaveLength(2)
  expect(copies[0]).toBe(copies[1])
  camera.fov++
  draw()
  expect(land.scene.overrideMaterial).toBeNull()
  for (let i = 0; i < 6; i++) draw()
  draw(false)
  expect(land.scene.overrideMaterial).toBeNull()

  let disposed = false
  copies[0].addEventListener('dispose', () => (disposed = true))
  land.reset()
  renderer.domElement = { width: 1280, height: 800 }
  draw()
  expect(disposed).toBe(true)
  expect(land.scene.overrideMaterial).toBeNull()
  for (let i = 0; i < 10; i++) draw()
  expect(copies.at(-1)!.image.width).toBe(1280)
  expect(copies.at(-1)!.image.height).toBe(800)
  land.reset()
})
