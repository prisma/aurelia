import * as T from 'three'
import { ground } from './common'
import type { Motion } from './motion'
import type { Landing } from './arrows'

const limit = 4096
// Independent particle systems would be expensive with 3,000 fighters. These short
// glints, sparks, dust puffs and blade trails share two bounded pools, independent of army count.
class Stream {
  private origin = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4)
  private detail = new T.InstancedBufferAttribute(new Float32Array(limit * 2), 2)
  private mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private count = 0
  constructor(scene: T.Scene, segments: number, vertexShader: string, fragmentShader: string) {
    const g = new T.InstancedBufferGeometry(),
      p = new T.PlaneGeometry(1, 1, 1, segments)
    g.index = p.index
    g.attributes = p.attributes
    g.setAttribute('origin', this.origin.setUsage(T.DynamicDrawUsage))
    g.setAttribute('detail', this.detail.setUsage(T.DynamicDrawUsage))
    const material = new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: 'attribute vec4 origin; attribute vec2 detail; varying vec4 info;\n' + vertexShader,
      fragmentShader: 'varying vec4 info;\n' + fragmentShader,
    })
    material.forceSinglePass = true
    this.mesh = new T.Mesh(g, material)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.renderOrder = 2
    scene.add(this.mesh)
  }
  add(x: number, y: number, z: number, u: number, a: number, b: number) {
    if (this.count >= limit) return
    const n = this.count++
    this.origin.setXYZW(n, x, y, z, u)
    this.detail.setXY(n, a, b)
  }
  flush() {
    this.mesh.geometry.instanceCount = this.count
    this.mesh.visible = this.count > 0
    if (this.count)
      for (const attr of [this.origin, this.detail]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, this.count * attr.itemSize)
        attr.needsUpdate = true
      }
    this.count = 0
  }
}
export class Impacts {
  private sparks: Stream
  private blades: Stream
  constructor(scene: T.Scene) {
    this.sparks = new Stream(
      scene,
      1,
      `
      void main(){
        float age=origin.w;
        float seed=detail.x;
        float u=fract(seed*.618);
        float style=detail.y;
        vec4 p=viewMatrix*vec4(origin.xyz,1.);
        float size=clamp(-p.z*.030,1.,9.);
        float fade=smoothstep(1.6,4.,-p.z);
        if(style>0.){
          vec3 velocity=vec3(sin(seed*3.44)*3.3,.78+u*3.74,cos(seed*7.22)*3.7);
          vec3 stepDir=(mat3(viewMatrix)*(velocity-vec3(0.,14.*age,0.)));
          p.xyz+=mat3(viewMatrix)*(velocity-vec3(0.,7.*age,0.))*age*sqrt(size);
          vec2 axis=stepDir.xy/max(.001,length(stepDir.xy));
          p.xy+=size*(axis*position.y*(.119+.15*u)+vec2(-axis.y,axis.x)*position.x*.047);
          fade*=1.-smoothstep(.03,.26+.18*u,age);
        }else if(style==0.){
          float a=u*1.38-.76;
          vec2 axis=vec2(sin(a),cos(a));
          p.xy+=size*(axis*position.y+vec2(axis.y,-axis.x)*position.x)*(.78+age*2.8);
          fade*=(1.-smoothstep(.01,.215,age));
        }else {
          float arrow=step(1.5,-style);
          p.xy+=position.xy*(.39+2.67*age)*(1.-arrow*.51);
          p.y+=age*.65;
          fade*=(.28+.29*arrow)*sin(age*3.14159);
        }
        gl_Position=projectionMatrix*p;
        info=vec4(uv*2.-1.,fade,style);
      }`,
      `
      void main(){
        vec2 d=abs(info.xy);
        float mag=max(0.,1.-dot(d,d));
        float a=info.z;
        vec3 color=vec3(1.,.43+.49*a,.089+.48*a);
        if(info.w==0.){
          float rays=(1.-smoothstep(.00,.084,min(d.x,d.y)))*mag;
          float hot=exp(-36.*dot(d,d));
          a*=.37*mag*mag+.8*rays+hot;
          color=vec3(1.,.63+.34*hot,.23+.62*hot);
        } else if(info.w<0.){
          a*=mag*mag;
          color=vec3(.74,.459,.24);
        } else a*=mag;
        gl_FragColor=vec4(color,a);
      }`
    )
    // A tapered crescent following the downward cut, or a straight glint along a thrusting spear.
    this.blades = new Stream(
      scene,
      8,
      `
      void main(){
        float kind=detail.y;
        float yaw=detail.x;
        float u=origin.w;
        float k=max(0.,min(1.,u*1.53-uv.y*.67));
        float phase=.23+1.34*k;
        float horse=step(3.5,kind);
        float len=(.84+.1*horse)+position.x*.148*(1.-.67*uv.y);
        vec3 p=vec3(-.453-.241*k-.19*horse,1.21+cos(phase)*len+.81*horse,.417+sin(phase)*len+.398*k);
        if(kind==2.)p=vec3(-.44,1.97-.48*k+position.x*.103,2.26+.828*k);
        p.xz=mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw))*p.xz;
        vec4 mv=viewMatrix*vec4(origin.xyz+p,1.);
        gl_Position=projectionMatrix*mv;
        float gain=smoothstep(0.,.28,u)*(1.-smoothstep(.53,.98,u))*smoothstep(1.8,4.,-mv.z);
        info=vec4(uv,gain,0.);
      }`,
      `
      void main(){
        float edge=1.-smoothstep(.016,.48,abs(info.x-.5));
        gl_FragColor=vec4(.82,.923,1.,info.z*(1.-info.y)*(.11+.62*edge));
      }`
    )
  }
  draw(motion: Motion, time: number, landings: Landing[]) {
    for (const a of landings) {
      const age = (time - a.at) / 0.54
      if (age >= 0 && age < 1) this.sparks.add(a.x, a.y + 0.11, a.z, age, 0, -2)
    }
    for (let i = 0; i < motion.units.length; i++) {
      const kind = i % 5
      for (const m of motion.units[i]) {
        if (!m.visible) continue
        const swing = time - m.swing
        if (!m.fall && kind !== 3 && swing >= 0 && swing < 0.32) {
          this.blades.add(m.x, ground(m.x, m.z), m.z, swing / 0.32, m.angle, kind)
        }
        if (m.fall > 0.44 && m.fall < 1.44) {
          this.sparks.add(m.x, ground(m.x, m.z) + 0.16, m.z, m.fall - 0.44, m.id, -1)
        }
        const age = time - m.hurt
        if (age < 0 || age > 0.44) continue
        const x = m.hitX,
          z = m.hitZ
        const y = ground(x, z) + (kind === 4 ? 1.96 : 1.26) + 0.24 * Math.sin(m.id)
        const seed = m.id * 1.17 + m.hurt
        if (age < 0.215) this.sparks.add(x, y, z, age, seed, 0)
        const amount = m.fall ? 11 : 5
        for (let j = 0; j < amount; j++) this.sparks.add(x, y, z, age, seed + j * 11, 1)
      }
    }
    this.sparks.flush()
    this.blades.flush()
  }
}
