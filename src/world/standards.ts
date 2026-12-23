import * as T from 'three'
import { HOUSES, type Formation } from '../game/shared'
import { canvas, haze, mapped } from './common'

function embroidery() {
  const c = canvas(384, 512)
  c.strokeStyle = c.fillStyle = 'white'
  c.lineWidth = 6
  c.strokeRect(14, 13, 356, 485)
  c.lineWidth = 2
  c.strokeRect(23, 22, 338, 467)
  c.translate(192, 224)
  for (let k = 0; k < 2; k++) {
    c.save()
    c.scale(k ? -1 : 1, 1)
    c.beginPath()
    c.arc(0, 0, 116, -0.431, 1.7)
    c.stroke()
    for (let i = 0; i < 12; i++) {
      c.save()
      c.rotate(1.48 - i * 0.169)
      c.translate(116, 0)
      for (const s of [-1, 1]) {
        c.save()
        c.scale(s, 1)
        c.beginPath()
        c.moveTo(0, 0)
        c.quadraticCurveTo(-3, -17, 19, -35)
        c.quadraticCurveTo(19, -10, 0, 0)
        c.fill()
        c.restore()
      }
      c.restore()
    }
    for (let j = 0; j < 6; j++) {
      c.beginPath()
      c.moveTo(0, -38 + j * 4)
      c.lineTo(113 - j * 11, -80 + j * 13)
      c.quadraticCurveTo(92 - j * 9, -46 + j * 9, 0, 4 + j * 3)
      c.fill()
    }
    c.beginPath()
    c.moveTo(0, -66)
    c.lineTo(18, -13)
    c.lineTo(31, 47)
    c.lineTo(0, 33)
    c.fill()
    c.restore()
  }
  c.beginPath()
  c.ellipse(-5, -53, 15, 12, 0, 0, 7)
  c.fill()
  c.font = 'bold 46px Georgia'
  c.textAlign = 'center'
  c.fillText('SPQR', 0, 205)
  return mapped(c)
}
const palette = HOUSES.map((p) => new T.Color(p.cloth).convertLinearToSRGB())
const limit = 56
export class Standards {
  private poles: T.InstancedMesh[] = []
  private flags: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private offset = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4)
  private color = new T.InstancedBufferAttribute(new Float32Array(limit * 3), 3)
  private m = new T.Matrix4()
  private count = 0
  constructor(scene: T.Scene) {
    const rod = new T.CylinderGeometry(0.044, 0.058, 5.9, 8)
    rod.translate(0, 2.92, 0)
    const bar = new T.CylinderGeometry(0.055, 0.055, 2.55, 8)
    bar.rotateZ(Math.PI / 2)
    bar.translate(0, 5.59, 0)
    const spear = new T.OctahedronGeometry(0.19)
    spear.scale(1, 2.6, 1)
    spear.translate(0, 6, 0)
    const sun = new T.SphereGeometry(0.185, 9, 7)
    sun.translate(0, 5.84, 0)
    for (const geo of [rod, bar, spear, sun]) {
      const mesh = new T.InstancedMesh(
        geo,
        new T.MeshBasicMaterial({ color: geo === rod ? 0x633718 : 0xedb356 }),
        limit
      )
      mesh.frustumCulled = false
      scene.add(mesh)
      this.poles.push(mesh)
    }
    const g = new T.InstancedBufferGeometry()
    const cloth = new T.PlaneGeometry(2.19, 2.92, 18, 18)
    g.index = cloth.index
    g.attributes = cloth.attributes
    g.setAttribute('origin', this.offset)
    g.setAttribute('tint', this.color)
    this.flags = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: { stamp: { value: embroidery() }, clock: { value: 0 } },
        side: T.DoubleSide,
        vertexShader: `
        attribute vec4 origin;
        attribute vec3 tint;
        varying vec3 dye,wp;
        varying vec2 vUv;
        uniform float clock;
        void main(){
          vUv=uv;
          float k=1.-uv.y;
          float a=origin.w;
          float breeze=clock*3.67+origin.x+origin.z-k*4.9+position.x*.965;
          vec3 p=position;
          p.y+=4.137+k*.12*sin(breeze*2.);
          p.z=k*(.574+.24*sin(breeze)+.166*cos(p.x*5.67+breeze));
          float c=cos(a),s=sin(a);
          p.xz=mat2(c,-s,s,c)*p.xz;
          p.x+=k*(.647+.25*sin(breeze));
          wp=p+origin.xyz;
          dye=tint;
          gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
        }`,
        fragmentShader: `
        varying vec3 dye,wp;
        varying vec2 vUv;
        uniform sampler2D stamp;
        ${haze}
        void main(){
          vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));
          float a=texture2D(stamp,vec2(gl_FrontFacing?vUv.x:1.-vUv.x,vUv.y)).a;
          vec3 rgb=mix(dye,vec3(1.,.752,.349),a);
          float f=abs(dot(n,normalize(vec3(.43,.4,-.87))));
          rgb*=.51+f*.72;
          gl_FragColor=vec4(haze(rgb,wp),1.);
        }`,
      })
    )
    this.flags.frustumCulled = false
    scene.add(this.flags)
  }
  add(f: Formation, x: number, y: number, z: number) {
    const i = this.count++,
      a = f.angle + 0.146 * Math.sin(f.id * 77)
    const color = palette[f.owner]
    this.offset.setXYZW(i, x, y, z, a)
    this.color.setXYZ(i, color.r, color.g, color.b)
    this.m.makeRotationY(a).setPosition(x, y, z)
    for (const p of this.poles) p.setMatrixAt(i, this.m)
  }
  flush(time: number) {
    this.offset.needsUpdate = true
    this.color.needsUpdate = true
    this.flags.material.uniforms.clock.value = time
    this.flags.geometry.instanceCount = this.count
    for (const p of this.poles) {
      p.count = this.count
      p.instanceMatrix.needsUpdate = true
    }
    this.count = 0
  }
}
