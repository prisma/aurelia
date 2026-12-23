import * as T from 'three'
import { CORPS, distance, type Formation, type Point } from '../game/shared'
import { surface } from './relief'

const segments = 162,
  span = (segments + 1) * 2,
  limit = CORPS.length * span

// One small ribbon mesh replaces a second full-resolution canvas. Each strip follows the terrain.
// The shader extrudes the centre line in clip space so it keeps its width at a grazing angle.
export class Routes {
  private centers = new T.BufferAttribute(new Float32Array(limit * 3), 3)
  private direction = new T.BufferAttribute(new Float32Array(limit * 2), 2)
  private style = new T.BufferAttribute(new Float32Array(limit * 3), 3)
  private mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private count = 0
  constructor(scene: T.Scene) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', this.centers)
    g.setAttribute('dir', this.direction)
    g.setAttribute('style', this.style)
    const indices = []
    for (let line = 0; line < CORPS.length; line++)
      for (let j = 0; j < segments; j++) {
        const i = line * span + 2 * j
        indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
      }
    g.setIndex(indices)
    const mat = new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: { clock: { value: 0 }, scale: { value: 1 } },
      vertexShader: `
        attribute vec2 dir;
        attribute vec3 style;
        uniform float scale;
        varying vec3 params;
        void main(){
          vec4 a=projectionMatrix*viewMatrix*vec4(position,1.);
          vec4 b=projectionMatrix*viewMatrix*vec4(position+vec3(dir.x,0.,dir.y),1.);
          float ar=projectionMatrix[1][1]/projectionMatrix[0][0];
          vec2 d=(b.xy*a.w-a.xy*b.w)*vec2(ar,1.);
          vec2 n=vec2(-d.y,d.x)/max(.00001,length(d));
          a.xy+=style.y*n*vec2(1./ar,1.)*.0059*a.w;
          gl_Position=a;
          params=vec3(style.x*52./scale,style.yz);
        }`,
      fragmentShader: `
        uniform float clock;
        varying vec3 params;
        void main(){
          float u=fract(params.x-clock*1.24);
          float alpha=(1.-smoothstep(.229,.34,abs(u-.5)))*(1.-smoothstep(.48,1.,abs(params.y)));
          vec3 ink=mix(vec3(1.,.909,.565),vec3(1.,.525,.321),params.z);
          ink=mix(ink,vec3(.184,.075,.055),smoothstep(.21,.64,abs(params.y)));
          gl_FragColor=vec4(ink,alpha*.94);
        }`,
    })
    mat.forceSinglePass = true
    this.mesh = new T.Mesh(g, mat)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.renderOrder = 3
    scene.add(this.mesh)
  }
  add(unit: Formation, forms: Formation[]) {
    const goal = unit.fallBack ?? unit.via ?? (unit.target !== null ? forms[unit.target] : unit.goal)
    if (!goal || this.count >= CORPS.length) return
    const length = distance(unit, goal)
    if (length < 1 || (!unit.fallBack && unit.fighting !== null && unit.target === unit.fighting)) return
    const steps = goal === unit.goal ? unit.crossing : undefined
    let start: Point = unit,
      end: Point = steps?.[0] ?? goal,
      index = 0,
      ahead = 0
    let section = distance(start, end)
    let total = section
    if (steps) for (let i = 0; i < steps.length; i++) total += distance(steps[i], steps[i + 1] ?? goal)
    const offset = this.count++ * span
    for (let j = 0; j <= segments; j++) {
      const travel = (total * j) / segments
      while (steps && index < steps.length && travel >= ahead + section) {
        ahead += section
        start = end
        end = steps[++index] ?? goal
        section = distance(start, end)
      }
      const dx = (end.x - start.x) / Math.max(0.001, section),
        dz = (end.z - start.z) / Math.max(0.001, section)
      const x = start.x + dx * (travel - ahead),
        z = start.z + dz * (travel - ahead)
      const y = surface(x, z) + 0.52
      for (let s = 0; s < 2; s++) {
        const k = offset + j * 2 + s
        this.centers.setXYZ(k, x, y, z)
        this.direction.setXY(k, dx, dz)
        this.style.setXYZ(k, travel, s * 2 - 1, +(!unit.fallBack && unit.target !== null))
      }
    }
    return goal
  }
  flush(clock = 0, zoom = 0) {
    this.mesh.visible = !!this.count
    if (this.count) {
      this.mesh.geometry.setDrawRange(0, this.count * segments * 6)
      this.mesh.material.uniforms.clock.value = clock
      this.mesh.material.uniforms.scale.value = Math.max(32, zoom)
      this.centers.needsUpdate = this.direction.needsUpdate = this.style.needsUpdate = true
    }
    this.count = 0
  }
}
