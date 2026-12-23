import * as T from 'three'
import type { Formation } from '../game/shared'
import { ground } from './common'
import type { Motion } from './motion'

const capacity = 520
const groundLimit = 860
export type Landing = { x: number; y: number; z: number; dx: number; dy: number; dz: number; at: number }
type Arrow = {
  id: number
  at: number
  x: number
  y: number
  z: number
  slot: number
  shot: number
  miss: boolean
  loosed: boolean
  landed: boolean
  dx: number
  dz: number
  dy: number
}
type Flight = { start: number; arrows: Arrow[] }

// A strip following the last few metres of an arrow's ballistic arc. The thin bright edge is kept
// legible when zoomed out. All shafts and all trails cost just two draw calls across the battlefield.
export class Arrows {
  private missiles: T.InstancedMesh
  private bands: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private start = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  private end = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  private paths: (Flight | undefined)[] = []
  readonly landings: Landing[] = []
  private dummy = new T.Object3D()
  private n = 0
  constructor(scene: T.Scene) {
    const shaft = new T.LatheGeometry(
      [
        [0.009, -0.49],
        [0.032, -0.45],
        [0.012, -0.325],
        [0.012, 0.34],
        [0.042, 0.353],
        [0.001, 0.5],
      ].map(([x, y]) => new T.Vector2(x, y)),
      5
    )
    shaft.rotateX(Math.PI / 2)
    this.missiles = new T.InstancedMesh(
      shaft,
      new T.ShaderMaterial({
        vertexShader: `
      varying vec3 tint;
      void main(){
        vec3 p=position;
        float dist=length(instanceMatrix[3].xyz-cameraPosition);
        p.xy*=clamp(dist*.056,1.,8.1);
        p.z*=clamp(dist*.017,1.,2.12);
        vec4 v=modelViewMatrix*instanceMatrix*vec4(p,1.);
        tint=p.z>.34?vec3(1.,.913,.588):p.z<-.32?vec3(.72,.426,.137):vec3(.124,.063,.042);
        if(dist<1.8)v.z=1.;
        gl_Position=projectionMatrix*v;
      }`,
        fragmentShader: `varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}`,
      }),
      capacity + groundLimit
    )
    this.missiles.frustumCulled = false
    this.missiles.instanceMatrix.setUsage(T.DynamicDrawUsage)
    const geo = new T.InstancedBufferGeometry()
    const strip = new T.PlaneGeometry(1, 1, 1, 6)
    geo.attributes = strip.attributes
    geo.index = strip.index
    geo.setAttribute('initial', this.start)
    geo.setAttribute('finale', this.end)
    const mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
      attribute vec4 initial;
      attribute vec4 finale;
      varying vec3 params;
      void main(){
        vec3 path=finale.xyz-initial.xyz;
        float w=initial.w;
        float k=max(0.,w-uv.y*clamp(7.8/length(path),.084,.18));
        vec3 pos=initial.xyz+k*path;
        pos.y+=4.*finale.w*k*(1.-k);
        vec3 velocity=path+vec3(0.,4.*finale.w*(1.-2.*k),0.);
        vec4 mv=viewMatrix*vec4(pos,1.);
        vec2 tangent=(mat3(viewMatrix)*velocity).xy;
        vec2 normal=vec2(-tangent.y,tangent.x)/max(.0001,length(tangent));
        mv.xy+=normal*position.x*clamp(-mv.z*.00245,.053,.54)*(1.-.71*uv.y);
        gl_Position=projectionMatrix*mv;
        params=vec3(uv.x,uv.y,smoothstep(1.,8.,-mv.z)*smoothstep(0.,.064,w));
      }`,
      fragmentShader: `
      varying vec3 params;
      void main(){
        float line=1.-smoothstep(.04,.5,abs(params.x-.5));
        float fade=1.-params.y;
        vec3 ink=mix(vec3(.32,.166,.073),vec3(1.,.818,.452),line);
        ink=mix(ink,vec3(1.,.973,.865),.58*line*fade);
        gl_FragColor=vec4(ink,params.z*(.32+.66*line)*fade*fade);
      }`,
    })
    mat.forceSinglePass = true
    this.bands = new T.Mesh(geo, mat)
    this.bands.frustumCulled = false
    scene.add(this.bands, this.missiles)
    this.hide()
  }
  private add(x: number, y: number, z: number, tx: number, ty: number, tz: number, u: number, h: number) {
    if (u < 0 || u >= 1 || this.n >= capacity) return
    const i = this.n++,
      o = this.dummy
    const dx = tx - x,
      dy = ty - y,
      dz = tz - z
    o.position.set(x + u * dx, y + u * dy + 4 * u * (1 - u) * h, z + u * dz)
    o.lookAt(o.position.x + dx, o.position.y + dy + 4 * h * (1 - 2 * u), o.position.z + dz)
    o.updateMatrix()
    this.missiles.setMatrixAt(i, o.matrix)
    this.start.setXYZW(i, x, y, z, u)
    this.end.setXYZW(i, tx, ty, tz, h)
  }
  private release(f: Formation, motion: Motion, t: number) {
    const group = motion.units[f.id],
      target = motion.units[f.aim!]
    if (!group || !target || !f.arrows || f.volleyAt === undefined || !f.flight) return
    if (t - f.volleyAt > f.flight + 0.46 || t < f.volleyAt) return
    let flight = this.paths[f.id]
    if (!flight || flight.start !== f.volleyAt) {
      const start = f.volleyAt
      const arrows = f.arrows.map((pair) => {
        const id = (pair >> 8) & 127
        return {
          id,
          at: start + ((id * 41) % 97) * 0.0025,
          slot: pair & 255,
          miss: !(pair & 32768),
          x: 0,
          y: 0,
          z: 0,
          shot: f.flight!,
          loosed: false,
          landed: false,
          dx: 0,
          dz: 0,
          dy: 0,
        }
      })
      flight = this.paths[f.id] = { start, arrows }
    }
    for (const a of flight.arrows) {
      const u = (t - a.at) / a.shot
      if (u < 0 || a.landed) continue
      const archer = group[a.id],
        victim = target[a.slot]
      if (u >= 1) {
        a.landed = true
        if (a.loosed && (a.miss || victim.fall) && this.landings.length < groundLimit) {
          const x = a.x + a.dx,
            z = a.z + a.dz
          this.landings.push({ x, y: ground(x, z), z, dx: a.dx, dy: a.dy, dz: a.dz, at: a.at + a.shot })
        }
        continue
      }
      if (!archer.visible || !victim.visible) continue
      if (!a.loosed) {
        a.loosed = true
        a.x = archer.x + 0.48 * Math.sin(archer.angle)
        a.z = archer.z + 0.48 * Math.cos(archer.angle)
        a.y = ground(a.x, a.z) + 1.56
      }
      const tx = victim.x + (a.miss ? Math.sin(a.id * 2.43) * 2.1 : 0)
      const tz = victim.z + (a.miss ? Math.cos(a.id * 7.31) * 2.1 : 0)
      const h = (a.shot - 0.48) * 12.8 * (0.78 + ((a.id * 7) % 13) * 0.036)
      const ty = ground(tx, tz) + (a.miss || victim.fall ? 0.04 : 1.13)
      a.dx = tx - a.x
      a.dz = tz - a.z
      a.dy = ty - a.y - 4 * h
      this.add(a.x, a.y, a.z, tx, ty, tz, u, h)
    }
  }
  // The review sends a high signal volley into the empty valley. Use actual bows
  // and the same stagger as the rigs, without ever producing a combat event.
  salute(motion: Motion, id: number, elapsed: number) {
    this.n = 0
    const archers = motion.units[id] ?? []
    for (const [i, m] of archers.entries()) {
      const u = (elapsed - ((i * 41) % 97) * 0.0025) / 2.1
      if (u < 0) continue
      const dx = Math.sin(m.angle),
        dz = Math.cos(m.angle)
      const x = m.x + dx * 0.56,
        z = m.z + dz * 0.56
      const y = ground(x, z) + 1.6
      this.add(x, y, z, x + 66 * dx, y - 1.6, z + 66 * dz, u, 15 + (i % 7) * 0.74)
    }
    this.flush(this.n)
  }
  draw(forms: Formation[], motion: Motion, t: number) {
    this.n = 0
    for (const f of forms)
      if (f.kind === 3) {
        if (f.phase) {
          this.release(f, motion, t)
          continue
        }
        if (f.fighting === null) continue
        // Exhibition battle in the title intro.
        const foe = forms[f.fighting],
          release = (t + f.id * 1.18) % 3.7
        const d = Math.hypot(f.x - foe.x, f.z - foe.z)
        for (let i = 0; i < 80; i++) {
          const x = f.x + ((i % 16) - 7.5) * 1.29,
            z = f.z + ((i % 5) - 2) * 1.37
          this.add(
            x,
            ground(x, z) + 1.55,
            z,
            foe.x + Math.sin(i) * 7,
            ground(foe.x, foe.z) + 0.8,
            foe.z + Math.cos(i * 3) * 7,
            (release - ((i * 19) % 73) * 0.004) / (0.48 + d * 0.018),
            d * 0.255
          )
        }
      }
    // Missed shafts lodge at their impact angle, then sink. Keep them in the same draw call.
    let count = this.n,
      remaining = 0
    for (const a of this.landings) {
      const age = t - a.at
      if (age >= 6.3 || age < 0) continue
      this.landings[remaining++] = a
      const k = 0.37 / Math.hypot(a.dx, a.dy, a.dz)
      const m = this.dummy
      m.position.set(a.x - a.dx * k, a.y - a.dy * k - Math.max(0, age - 5) * 1.4, a.z - a.dz * k)
      m.lookAt(m.position.x + a.dx, m.position.y + a.dy, m.position.z + a.dz)
      m.updateMatrix()
      this.missiles.setMatrixAt(count++, m.matrix)
    }
    this.landings.length = remaining
    this.flush(count)
  }
  private flush(count: number) {
    this.missiles.count = count
    this.bands.geometry.instanceCount = this.n
    this.bands.visible = this.n > 0
    this.missiles.visible = count > 0
    if (count)
      for (const attr of [this.start, this.end, this.missiles.instanceMatrix]) {
        const size = attr === this.missiles.instanceMatrix ? count : this.n
        if (!size) continue
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, size * attr.itemSize)
        attr.needsUpdate = true
      }
  }
  reset() {
    this.paths = []
    this.landings.length = 0
    this.hide()
  }
  hide() {
    this.bands.visible = this.missiles.visible = false
  }
}
