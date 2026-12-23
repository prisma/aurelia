import * as T from 'three'
import { CORPS, RADIUS, type Formation } from '../game/shared'
import { Arrows } from './arrows'
import { surface } from './relief'
import { Impacts } from './impacts'
import type { Motion } from './motion'
import { Routes } from './routes'

const samples = 272
class Ring {
  mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
  private last = { x: Infinity, z: Infinity, rad: -1, width: -1 }
  private pos = new T.BufferAttribute(new Float32Array((samples + 1) * 6), 3)
  constructor(scene: T.Scene) {
    const geometry = new T.BufferGeometry(),
      index = []
    geometry.setAttribute('position', this.pos)
    for (let j = 0; j < samples * 2; j += 2) index.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
    geometry.setIndex(index)
    this.mesh = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        opacity: 0.8,
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    scene.add(this.mesh)
  }
  show(x: number, z: number, rad: number, color: string, width: number, opacity = 0.85) {
    this.mesh.visible = true
    this.mesh.material.color.set(color)
    this.mesh.material.opacity = opacity
    if (this.last.x === x && this.last.z === z && this.last.rad === rad && this.last.width === width) return
    Object.assign(this.last, { x, z, rad, width })
    for (let j = 0; j <= samples; j++) {
      const a = (2 * Math.PI * j) / samples
      for (let k = 0; k < 2; k++) {
        const px = x + Math.sin(a) * (rad + k * width),
          pz = z - Math.cos(a) * (rad + k * width)
        this.pos.setXYZ(j * 2 + k, px, surface(px, pz) + (rad > 100 ? 0.43 : 0.17), pz)
      }
    }
    this.pos.needsUpdate = true
  }
}

export class Tactics {
  private rings: Ring[]
  private arrows: Arrows
  private impacts: Impacts
  private routes: Routes
  constructor(
    scene: T.Scene,
    private motion: Motion
  ) {
    this.routes = new Routes(scene)
    this.rings = Array.from({ length: 12 }, () => new Ring(scene))
    this.impacts = new Impacts(scene)
    this.arrows = new Arrows(scene)
  }
  draw(forms: Formation[], selected: Set<number>, clock: number, zoom: number) {
    let n = 0
    this.motion.highlighted = selected
    this.rings[n++].show(0, 0, RADIUS, '#fdd696', 1, 0.45)
    for (const f of forms)
      if (selected.has(f.id) && f.hp > 0) {
        const scatter =
          f.phase === 'melee' ||
          f.phase === 'broken' ||
          f.phase === 'flee' ||
          f.phase === 'wheel' ||
          f.phase === 'regroup'
        if (!scatter || zoom > 148)
          this.rings[n++].show(
            f.x,
            f.z,
            (f.spread ?? 11) + 0.75,
            '#fff0a2',
            Math.max(0.23, zoom * 0.0036),
            scatter ? 0.42 : 0.74
          )
        const goal = this.routes.add(f, forms)
        if (goal)
          this.rings[n++].show(
            goal.x,
            goal.z,
            Math.max(1.24, zoom * 0.017),
            f.fallBack || f.target === null ? '#ffed88' : '#ff9771',
            Math.max(0.25, zoom * 0.0036)
          )
        if (f.kind === 3) this.rings[n++].show(f.x, f.z, CORPS[f.kind].range, '#ffe8aa', 0.34, 0.42)
      }
    for (; n < this.rings.length; n++) this.rings[n].mesh.visible = false
    this.routes.flush(clock, zoom)
    this.volley(forms, clock)
  }
  volley(forms: Formation[], clock: number) {
    this.arrows.draw(forms, this.motion, clock)
    this.impacts.draw(this.motion, clock, this.arrows.landings)
  }
  salute(id: number, elapsed: number) {
    this.arrows.salute(this.motion, id, elapsed)
  }
  reset() {
    this.arrows.reset()
    this.hide()
  }
  hide() {
    this.motion.highlighted = undefined
    this.routes.flush()
    for (const r of this.rings) r.mesh.visible = false
    this.arrows.hide()
  }
}
