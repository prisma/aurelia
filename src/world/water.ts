import * as T from 'three'
import { breadth, channel, ford, waterLevel } from '../game/river'
import { ground, haze, random, smooth } from './common'
import { bed } from './relief'
import { Wakes } from './wakes'
import { sections } from './sections'

const surfaceVertex = `
attribute vec3 flow;
varying vec3 wp,current;
varying vec4 projected;
void main(){
  wp=position;
  current=flow;
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
  projected=gl_Position;
}`

const surfaceFragment = `
uniform sampler2D sky,mirror;
uniform float intensity;
uniform float clock;
varying vec3 wp,current;
varying vec4 projected;
${haze}
float rand(vec2 p){
  vec3 a=fract(p.xyx*.1031);
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(rand(i),rand(i+vec2(1.,0.)),f.x),mix(rand(i+vec2(0.,1.)),rand(i+1.),f.x),f.y);
}
void main(){
  vec3 view=normalize(cameraPosition-wp);
  float d=length(cameraPosition-wp);
  vec2 p=wp.xz,flow=vec2(p.x-clock*1.23,current.x);
  float chop=1.-smoothstep(24.,255.,d);
  float v=noise(p*.33+vec2(-.26,.16)*clock);
  vec2 a=p*vec2(2.7,7.6)+vec2(-1.81,.91)*clock+v*2.34;
  vec2 b=p*vec2(1.66,3.12)-vec2(1.41,.55)*clock;
  vec2 ripple=vec2(noise(a),noise(b))-.5;
  float shallow=1.-smoothstep(.035,.54,current.y);
  float falls=1.-smoothstep(0.,12.,abs(p.x+467.));
  float shoal=smoothstep(.12,.78,current.z)*.53+falls;
  vec3 normal=normalize(vec3((.11*chop+.058)*ripple.x,1.,(.26*chop+.069)*ripple.y+.083*(v-.5)));
  vec3 dir=reflect(-view,normal);
  float fresnel=.095+.68*pow(1.-clamp(dot(normal,view),0.,1.),4.);
  vec2 uv=vec2(fract(atan(dir.x,-dir.z)/6.283185+.23),asin(clamp(dir.y,0.,1.))*1.05+.129);
  uv.x=1.-abs(uv.x*2.-1.);
  vec3 refl=texture2D(sky,uv).rgb;
  float fleck=noise(flow*vec2(.17,.62)+v*.84);
  float shadow=.48+.52*smoothstep(-.03,.52,current.y+.14*(v-.56));
  vec3 deep=mix(vec3(.058,.247,.254),vec3(.134,.482,.51),.27+.53*v+.14*fleck);

  vec3 pool=mix(deep,vec3(.408,.597,.51),shallow*.88)*shadow;
  // Submerged gravel bars follow the same three full-speed paths marked on the chart.
  float stone=noise(p*vec2(1.33,2.21));
  float gravel=smoothstep(.43,.82,current.z+.28*(v-.5));
  pool=mix(pool,vec3(.554,.647,.485)*(.72+.46*stone+.23*fleck),gravel*.94);
  // Reflected sky and glitter from the low western sun.
  vec3 sun=normalize(vec3(.42,.255,-1.));
  float glow=max(0.,dot(dir,sun));
  vec3 outColor=mix(pool,refl,fresnel*.92);
  outColor+=vec3(1.,.749,.411)*(.23*pow(glow,9.)+1.83*pow(glow,268.));
  float edge=1.-smoothstep(-.012,.128,abs(current.y-.027));
  float foam=smoothstep(.56,.87,fleck+.24*ripple.x+.11*v);
  float seams=smoothstep(.79,.98,noise(b*1.45+ripple*1.8));
  if(intensity>0.){
    vec2 at=projected.xy/projected.w*.5+.5;
    at+=ripple*vec2(.008,.039)*(.51+.49*chop);
    vec4 reflection=texture2D(mirror,at);
    float k=step(.012,dot(reflection.rgb,vec3(1.)))*intensity;
    outColor=mix(outColor,reflection.rgb*vec3(.79,.91,.91),k*(.32+.64*fresnel));
  }
  outColor+=vec3(.92,.948,.857)*smoothstep(.68,.95,stone)*gravel*.37;
  outColor+=vec3(.58,.72,.72)*(.07*seams*chop+.095*fleck+.48*foam*shoal+.59*foam*edge);
  float shade=smoothstep(0.,4.,min(abs(p.x+154.),abs(p.x-76.))-8.);
  float drop=1.-smoothstep(6.,12.,abs(p.x+476.));
  float fallsGlow=noise(vec2(p.y*.42,p.x*.14-clock*2.3));
  outColor=mix(outColor,vec3(.78,.875,.898),drop*(.32+.61*fallsGlow));
  outColor*=mix(vec3(.43,.53,.64),vec3(1.),shade);
  gl_FragColor=vec4(haze(outColor,wp),1.);
}`

function river(clock: { value: number }, sky: T.Texture, mirror: T.Texture, intensity: { value: number }) {
  const p: number[] = [],
    flow: number[] = [],
    idx: number[] = []
  const width = 50
  // Extend the mesh a few metres below the bank. The terrain depth test
  // cuts a continuous irregular shoreline around gravel bars and causeways.
  for (let x = -636; x <= 688; x += 2) {
    const bay = Math.sqrt(Math.max(0, 1 - ((x - 557) / 166) ** 2)) * 125
    const z0 = channel(x),
      base = waterLevel(x) + 39 * smooth((-x - 467) / 18)
    const w = breadth(x) + 7
    const r = Math.max(w, bay + Math.abs(z0 - 181))
    const size = x >= 390 ? r + 12 : w
    for (let i = 0; i <= width; i++) {
      const v = ((i / width) * 2 - 1) * size,
        z = z0 + v
      const k = p.length / 3
      p.push(x, base, z)
      flow.push(v, Math.min(1.25, base - bed(x, z)), ford(x))
      if (x < 688 && i < width) idx.push(k, k + 1, k + width + 1, k + 1, k + width + 2, k + width + 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('flow', new T.Float32BufferAttribute(flow, 3))
  g.setIndex(idx)
  const material = new T.ShaderMaterial({
    uniforms: { clock, sky: { value: sky }, mirror: { value: mirror }, intensity },
    vertexShader: surfaceVertex,
    fragmentShader: surfaceFragment,
  })
  return sections(g, material, 96)
}

export class River {
  private clock = { value: 0 }
  private reflection = new T.WebGLRenderTarget(512, 288)
  private intensity = { value: 0 }
  private view = new T.Frustum()
  private matrix = new T.Matrix4()
  private lastMirror = new T.Matrix4()
  private surface: T.Mesh[]
  readonly wakes = new Wakes()
  constructor(
    scene: T.Scene,
    sky: T.Texture,
    private mirrored: T.Scene
  ) {
    this.surface = river(this.clock, sky, this.reflection.texture, this.intensity)
    scene.add(...this.surface)
    scene.add(this.wakes)
    scene.add(spray(this.clock))
  }
  reset() {
    this.lastMirror.identity()
  }
  draw(time: number, renderer: T.WebGLRenderer, camera: T.Camera) {
    const { x, y, z } = camera.position
    const shoreDistance = Math.abs(z - channel(x)) - breadth(x)
    this.intensity.value = (1 - smooth((y - 34) / 59)) * (1 - smooth((shoreDistance - 96) / 86))
    if (this.intensity.value > 0) {
      // The boats and spans are static. Only their distortion in the river
      // changes every frame. Reuse their image until the view changes.
      this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      this.view.setFromProjectionMatrix(this.matrix)
      if (
        !this.surface.some((mesh) => this.view.intersectsBox(mesh.geometry.boundingBox!)) ||
        !this.mirrored.children.some((mesh) => this.view.intersectsObject(mesh))
      ) {
        this.intensity.value = 0
      } else if (!this.matrix.equals(this.lastMirror)) {
        renderer.setRenderTarget(this.reflection)
        renderer.render(this.mirrored, camera)
        renderer.setRenderTarget(null)
        this.lastMirror.copy(this.matrix)
      }
    }
    this.clock.value = time
    this.wakes.flush()
  }
}

// Windblown spray above the cascade, and the thin columns of woodsmoke
// over the city and the camps. Billboards share one draw and a soft edge.
export const hearths = [
  [-247, -446],
  [-174, -458],
  [-311, -404],
  [296, -405],
  [129, 460],
  [-272, 368],
  [-299, 350],
]
function spray(clock: { value: number }) {
  const geom = new T.InstancedBufferGeometry(),
    quad = new T.PlaneGeometry()
  geom.index = quad.index
  geom.attributes = quad.attributes
  const attrs: number[] = [],
    seed: number[] = []
  const rand = random(2716)
  for (const [x, z] of [[-462, channel(-462)], ...hearths]) {
    const mist = x === -462
    for (let i = 0; i < (mist ? 90 : 35); i++) {
      attrs.push(x, mist ? waterLevel(x) : ground(x, z) + (z < 0 ? 9 : 1), z, +mist)
      seed.push(rand(), rand(), rand(), rand())
    }
  }
  geom.instanceCount = attrs.length / 4
  geom.setAttribute('origin', new T.InstancedBufferAttribute(new Float32Array(attrs), 4))
  geom.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(seed), 4))
  const p = new T.Mesh(
    geom,
    new T.ShaderMaterial({
      uniforms: { clock },
      transparent: true,
      depthWrite: false,
      vertexShader: `
    uniform float clock;
    attribute vec4 origin,seed;
    varying vec2 pt;
    varying float density,mist;
    void main(){
      mist=origin.w;
      float t=fract(clock*(mist>.5?.24:.047)+seed.x);
      vec3 v=origin.xyz;
      v.y+=mix(64.,15.,mist)*t;
      v.z+=(seed.y-.5)*mix(t*19.,38.,mist);
      v.x+=mix(29.*t*t,9.*t,mist)+(seed.z-.5)*t*22.;
      vec4 mv=viewMatrix*vec4(v,1.);
      mv.xy+=position.xy*(3.5+t*22.+seed.w*6.);
      pt=position.xy*2.;
      density=sin(t*3.14159)*mix(.12,.29,mist);
      gl_Position=projectionMatrix*mv;
    }`,
      fragmentShader: `varying vec2 pt;varying float density,mist;
    void main(){
      float u=clamp(1.-dot(pt,pt),0.,1.);
      gl_FragColor=vec4(mix(vec3(.432,.394,.35),vec3(.9,.92,.88),mist),density*u*u);
    }`,
    })
  )
  p.frustumCulled = false
  return p
}
