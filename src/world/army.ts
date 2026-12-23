import * as T from 'three'
import { HOUSES, CORPS, strength, dimensions } from '../game/shared'
import type { Formation } from '../game/shared'
import { ground, random, smooth, type Assets } from './common'
import { liftedBlade, LOOSE, reviewTime } from './flyover'
import { soldier } from './models'
import { Motion } from './motion'
import { shore, waterLevel } from '../game/river'
import type { Wakes } from './wakes'
import { Standards } from './standards'
import { troopVertex, troopFragment } from './troop-shader'

const dyes = HOUSES.map((p) => new T.Color(p.cloth).convertLinearToSRGB())
const unselected: ReadonlySet<number> = new Set()
const rng = random(415)
const spots = Array.from({ length: 160 }, () => ({ x: rng() - 0.5, z: rng() - 0.5, k: rng() }))
class Batch {
  count = 0
  mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  attributes: Record<string, T.InterleavedBufferAttribute> = {}
  private data: T.InstancedInterleavedBuffer
  constructor(
    scene: T.Scene,
    g: T.InstancedBufferGeometry,
    material: T.ShaderMaterial,
    limit: number,
    shadow = false
  ) {
    // A whole pose changes together. Upload the occupied rows in one
    // contiguous range per batch, even for a mixed near/far formation.
    const stride = shadow ? 7 : 16
    this.data = new T.InstancedInterleavedBuffer(new Float32Array(limit * stride), stride)
    this.data.setUsage(T.DynamicDrawUsage)
    let offset = 0
    const add = (key: string, n: number) => {
      const attr = new T.InterleavedBufferAttribute(this.data, n, offset)
      offset += n
      g.setAttribute(key, attr)
      this.attributes[key] = attr
    }
    add('placement', 4)
    if (shadow) add('slope', 3)
    if (!shadow) {
      add('pose', 4)
      add('gesture', 4)
      add('stride', 1)
      add('cloth', 3)
    }
    this.mesh = new T.Mesh(g, material)
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
  }
  flush() {
    this.mesh.visible = this.count > 0
    this.mesh.geometry.instanceCount = this.count
    if (this.count) {
      this.data.clearUpdateRanges()
      this.data.addUpdateRange(0, this.count * this.data.stride)
      this.data.needsUpdate = true
    }
    this.count = 0
  }
}
function shadows(scene: T.Scene) {
  const plane = new T.PlaneGeometry(1, 1)
  const g = new T.InstancedBufferGeometry()
  g.attributes = plane.attributes
  g.index = plane.index
  return new Batch(
    scene,
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetUnits: -2,
      polygonOffsetFactor: -0.64,
      side: T.DoubleSide,
      vertexShader: `
      varying vec2 p;
      varying vec3 selection;
      attribute vec3 slope;
      attribute vec4 placement;
      void main(){
        p=position.xy*2.;
        vec2 dir=vec2(-.426,.905);
        vec2 drift=dir*(p.y+.62)*2.21+vec2(.905,.426)*p.x*placement.w;
        if(placement.w<0.)drift=vec2(p.x*1.21,(p.y+.21)*1.07);
        selection=vec3(drift/max(.4,placement.w),slope.z);
        vec3 wp=placement.xyz+vec3(drift.x,.042+dot(drift,slope.xy),drift.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
      fragmentShader: `
      varying vec2 p;
      varying vec3 selection;
      void main(){
        float core=length((p+vec2(0.,.62))*vec2(1.14,2.67));
        float contact=1.-smoothstep(.12,.94,core);
        float body=1.-smoothstep(.22,.98,length((p-vec2(0.,.16))*vec2(1.28,1.028)));
        float streak=1.-smoothstep(.1,.48,length(vec2(p.x,p.y-clamp(p.y,-.46,.49))));
        float alpha=min(.84,.73*contact+.21*body+.25*streak);
        float rim=1.-smoothstep(.018,.094,abs(length(selection.xy)-.594));
        float mark=rim*selection.z;
        gl_FragColor=vec4(mix(vec3(.049,.031,.032),vec3(1.,.862,.444),mark),max(alpha,.86*mark));
      }`,
    }),
    7600,
    true
  )
}
export class Army {
  readonly motion = new Motion()
  private troops: Batch[][]
  private material: T.ShaderMaterial
  private shadow: Batch
  private standards: Standards
  private frustum = new T.Frustum()

  private individual = new T.Sphere(new T.Vector3(), 1.94)
  private vp = new T.Matrix4()
  constructor(scene: T.Scene, textures: Assets) {
    const material = (this.material = new T.ShaderMaterial({
      uniforms: {
        clock: { value: 0 },
        armament: { value: textures.armament },
        materials: { value: textures.materials },
      },
      side: T.DoubleSide,
      vertexShader: troopVertex,
      fragmentShader: troopFragment,
    }))
    this.troops = Array.from({ length: 5 }, (_, kind) =>
      Array.from({ length: 3 }, (_, lod) => new Batch(scene, soldier(kind, lod), material, 2400))
    )
    this.shadow = shadows(scene)
    this.standards = new Standards(scene)
  }
  reset() {
    this.motion.clear()
  }
  draw(formations: Formation[], camera: T.PerspectiveCamera, time: number, wakes: Wakes, salute?: number) {
    wakes.reset()
    this.frustum.setFromProjectionMatrix(
      this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    )
    this.material.uniforms.clock.value = time
    const cp = camera.position
    const highlighted = this.motion.highlighted ?? unselected
    const cue = salute === undefined ? 0 : reviewTime(time, formations.length / CORPS.length)
    for (const f of formations) {
      const group = this.motion.units[f.id]
      const active = strength(f)
      const { kind, x, z, angle } = f
      const dye = dyes[f.owner]
      const sign = kind === 4 ? 1 : 0
      const chosen = highlighted.has(f.id) ? 1 : 0
      const sn = Math.sin(angle),
        cs = Math.cos(angle)
      const { cols, gap, row } = dimensions(kind)
      const line = (CORPS[kind].soldiers / cols - 1) * row * 0.5
      const count = group?.length ?? active
      for (let i = 0; i < count; i++) {
        const pose = group?.[i]
        if (pose && !pose.visible) continue
        const spot = spots[(i + f.id * 37) % 160]
        const fall = pose?.fall ?? 0
        let swing = pose ? time - pose.swing : 10
        let guard = +f.brace
        let px, pz, heading, walk, fight
        if (pose) {
          px = pose.x
          pz = pose.z
          heading = pose.angle
          walk = pose.walk
          fight = pose.fight
          // A ceremonial volley and shield salute during the review. These only affect
          // the displayed pose. No hit, stamina or order enters the live simulation.
          if (f.id === salute) {
            if (kind === 3) {
              const release = cue - LOOSE - ((i * 41) % 97) * 0.0025
              fight = smooth((cue - 2) / 0.7)
              swing = Math.min(3.9, 3.66 + release)
            } else if (kind === 4) {
              walk = 0.23
            } else {
              swing = cue - [5.85, 7.66, 4.28][kind] - 0.08 * spot.k
              fight = smooth((swing + 0.33) / 0.38) * (1 - smooth((swing - 0.25) / 0.64))
              if (kind === 1) {
                const lift = liftedBlade(cue, Math.floor(i / cols), spot.k)
                guard = -lift
                fight *= 1 - lift
              }
            }
          }
        } else {
          // The non-interactive intro is staged in unbroken marching ranks.
          const across = ((i % cols) - (cols - 1) * 0.5) * gap + spot.x * 0.32
          const depth = line - Math.floor(i / cols) * row + spot.z * 0.34
          px = x + cs * across + sn * depth
          pz = z - sn * across + cs * depth
          heading = angle + spot.x * 0.147
          walk = +f.moving
          fight = +(f.fighting !== null && (kind === 3 || i < cols * 2))
        }
        const py = ground(px, pz)
        const water = waterLevel(px)
        const wet = water - py > 0.05 && shore(px, pz) < 1
        const wading = wet && !fall && walk > 0.15
        if (wading) wakes.wading[f.id]++
        this.individual.center.set(px, py + 1.16, pz)
        if (!this.frustum.intersectsSphere(this.individual)) continue
        const d = (px - cp.x) ** 2 + (pz - cp.z) ** 2 + (py - cp.y) ** 2
        if (d < 2.55) continue
        // Bodies stay where they fell. Use a lighter mesh after the fall has settled.
        // Distinct enter/exit distances stop mesh changes while soldier and camera bob at a boundary.
        // Stagger thresholds slightly so an entire row never changes detail at once.
        const previous = pose?.detail ?? -1
        const jitter = 0.945 + spot.k * 0.11
        const near = (fall > 1.5 ? 9 : 16.5) * jitter * (previous === 0 ? 1.12 : previous > 0 ? 0.9 : 1)
        const medium = (fall > 1.5 ? 25 : 54) * jitter * (previous === 2 ? 0.91 : previous >= 0 ? 1.08 : 1)
        const lod = d < near * near ? 0 : d < medium * medium ? 1 : 2
        if (pose) pose.detail = lod
        const batch = this.troops[kind][lod]
        const k = batch.count++
        batch.attributes.placement.setXYZW(k, px, py, pz, heading)
        batch.attributes.pose.setXYZW(k, spot.k, walk, fight, sign)
        batch.attributes.gesture.setXYZW(k, swing, pose ? time - pose.hurt : 10, guard, fall)
        batch.attributes.cloth.setXYZ(k, dye.r, dye.g, dye.b)
        const stride = kind === 4 ? 1.28 : kind === 1 ? 0.67 : kind === 0 ? 0.9 : 1
        const pace = pose && salute !== f.id ? pose.travel * stride : time
        batch.attributes.stride.setX(k, pace)
        if (wading && d < 148 ** 2) wakes.addStep(px, water, pz, heading, sign, pace, walk, spot.k)
        if (fall > 1.8 && d > 44 ** 2) continue
        const shadowIndex = this.shadow.count++
        this.shadow.attributes.placement.setXYZW(
          shadowIndex,
          px,
          wet ? water : py,
          pz,
          fall > 1 ? -1 : sign ? 1.12 : 0.84
        )
        this.shadow.attributes.slope.setXYZ(
          shadowIndex,
          wet ? -0.006 : py - ground(px - 1, pz),
          wet ? 0 : ground(px, pz + 1) - py,
          fall ? 0 : chosen
        )
      }
      const y = ground(x, z)
      if (active && (cp.x - x) ** 2 + (cp.z - z) ** 2 + (cp.y - y - 4) ** 2 > 6 ** 2)
        this.standards.add(f, x, y, z)
    }
    this.standards.flush(time)
    for (const lods of this.troops) for (const batch of lods) batch.flush()
    this.shadow.flush()
  }
}
