import * as T from 'three'
import { ground, instance, random } from './common'
import { gridStep, gridWidth, halfGrid, relief } from './relief'
import { shore, waterLevel } from '../game/river'
import { extent } from './countryside'
import type { Formation } from '../game/shared'

export class Atmosphere {
  private dust: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private blades: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private origins = new T.InstancedBufferAttribute(new Float32Array(64 * 4), 4, false, 12)
  private amount = new Float32Array(64)
  private stamp = -1
  private breeze: (camera: T.Camera, time: number) => void
  private flock: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  constructor(
    scene: T.Scene,
    groundMap: { light: T.Texture; cover: T.Texture; breeze: (camera: T.Camera, time: number) => void }
  ) {
    this.breeze = groundMap.breeze
    const rand = random(127)
    // Twelve puffs per formation share one origin. A circumscribed polygon
    // bounds the radial falloff, avoiding transparent corners over the lens.
    const sides = 16
    const pc = new T.CircleGeometry(0.5 / Math.cos(Math.PI / sides), sides),
      g = new T.InstancedBufferGeometry()
    g.index = pc.index
    g.attributes = pc.attributes
    g.setAttribute('origin', this.origins)
    const s: number[] = []
    for (let j = 0; j < 64 * 12; j++) s.push(rand(), rand(), rand(), rand())
    instance(g, 'seed', s, 4)
    this.dust = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: { clock: { value: 0 } },
        transparent: true,
        depthWrite: false,
        vertexShader: `
      attribute vec4 origin,seed;
      uniform float clock;
      varying vec2 coord;
      varying float alpha;
      void main(){
        if(origin.w<.001){
          gl_Position=vec4(2.,2.,2.,1.);
          alpha=0.;coord=vec2(0.);return;
        }
        float k=fract(clock*.156+seed.x);
        vec3 p=origin.xyz;
        p.x+=seed.y*23.-12.+k*9.;
        p.z+=seed.z*16.-7.;
        p.y+=seed.w*1.14+k*3.64;
        vec4 mv=viewMatrix*vec4(p,1.);
        alpha=sin(k*3.14159)*.145*origin.w*smoothstep(0.,5.,-mv.z);
        // Solve the falloff for half an 8-bit step. Beyond this contour
        // the contribution rounds to zero even against a black background.
        float radius=sqrt(max(0.,1.-sqrt((.5/255.)/max(alpha,.00001))));
        coord=position.xy*(2.*radius);
        mv.xy+=coord*vec2(7.5,4.)*(.75+1.25*k);
        gl_Position=projectionMatrix*mv;
      }`,
        fragmentShader: `
        varying vec2 coord;
        varying float alpha;
        void main(){
          float fade=max(0.,1.-dot(coord,coord));
          gl_FragColor=vec4(.934,.736,.452,alpha*fade*fade);
        }`,
      })
    )
    this.dust.frustumCulled = false
    scene.add(this.dust)
    const data = new Uint16Array(relief.length * 2)
    for (let i = 0; i < relief.length; i++) {
      const x = (i % gridWidth) * gridStep - halfGrid,
        z = Math.floor(i / gridWidth) * gridStep - halfGrid
      data[i * 2] = T.DataUtils.toHalfFloat(relief[i])
      data[i * 2 + 1] = T.DataUtils.toHalfFloat(Math.min(1, Math.max(0, (shore(x, z) - 2) * 0.35)))
    }
    const heights = new T.DataTexture(data, gridWidth, gridWidth, T.RGFormat, T.HalfFloatType)
    heights.magFilter = heights.minFilter = T.LinearFilter
    heights.needsUpdate = true
    const grass = new T.InstancedBufferGeometry(),
      blades: number[] = []
    grass.setAttribute('position', new T.Float32BufferAttribute([-0.034, 0, 0, 0.034, 0, 0, 0, 1, 0.06], 3))
    for (let j = 0; j < 52000; j++) blades.push(rand() * 46 - 23, rand() * 46 - 23, rand(), rand())
    instance(grass, 'seed', blades, 4)
    this.blades = new T.Mesh(
      grass,
      new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: {
          clock: { value: 0 },
          heights: { value: heights },
          field: { value: groundMap.cover },
          light: { value: groundMap.light },
        },
        vertexShader: `
      attribute vec4 seed;
      uniform float clock;
      uniform sampler2D heights,light,field;
      varying vec3 rgb;
      void main(){
        vec2 p=mod(seed.xy-cameraPosition.xz+23.,46.)-23.+cameraPosition.xz;
        vec2 land=texture2D(heights,p/${gridStep * gridWidth}.+.5).rg;
        float y=land.r;
        float r=(1.-smoothstep(14.,23.,length(p-cameraPosition.xz)))*(1.-smoothstep(7.,12.,cameraPosition.y-y));
        if(r*land.g<.01){gl_Position=vec4(2.,2.,2.,1.);rgb=vec3(0.);return;}
        // A blade is under half a metre tall. Skip the colour and light
        // lookups for the half of the meadow safely behind the lens.
        vec3 eye=vec3(p.x,y,p.y)-cameraPosition;
        if(dot(eye,vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z))>.6){
          gl_Position=vec4(2.,2.,2.,1.);rgb=vec3(0.);return;
        }
        vec2 atlas=p*vec2(1.,-1.)/${extent * 2}.+.5;
        vec3 lm=texture2D(light,atlas).rgb;
        vec3 fieldColor=texture2D(field,atlas).rgb;
        float crop=smoothstep(.12,.29,length(fieldColor-.6));
        r*=1.-smoothstep(.05,.43,lm.r-lm.g);
        r*=land.g;
        if(r<.01){gl_Position=vec4(2.,2.,2.,1.);rgb=vec3(0.);return;}
        float h=position.y*(.103+seed.z*seed.z*.29+.19*crop)*r;
        p+=position.x*vec2(sin(seed.w*16.),cos(seed.w*16.))*r;
        p.x+=h*(.25+.344*sin(clock*2.+p.x*.41+p.y*.63)+seed.w-.5);
        rgb=mix(vec3(.306,.274,.098),vec3(.944,.784,.395),.71*position.y+seed.z*.25);
        rgb=mix(rgb,fieldColor*(.46+.91*position.y),crop*.86);
        if(seed.z>.98)rgb+=vec3(.22,-.12,-.12);
        gl_Position=projectionMatrix*viewMatrix*vec4(p.x,y+h-.06,p.y,1.);
      }`,
        fragmentShader: `
        varying vec3 rgb;
        void main(){gl_FragColor=vec4(rgb,1.);}
      `,
      })
    )
    this.blades.frustumCulled = false
    scene.add(this.blades)
    const flock = new T.InstancedBufferGeometry()
    flock.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [0, 0, -0.16, -0.97, 0.21, 0, 0, 0, 0.23, 0, 0, -0.16, 0, 0, 0.23, 0.97, 0.21, 0],
        3
      )
    )
    const birds: number[] = []
    for (let i = 0; i < 40; i++) birds.push(rand() * 94 - 47, rand() * 19, rand() * 55, rand() * 14)
    instance(flock, 'seed', birds, 4)
    this.flock = new T.Mesh(
      flock,
      new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: { clock: { value: 0 } },
        vertexShader: `
        attribute vec4 seed;
        uniform float clock;
        void main(){
          vec3 p=position;
          p.y+=abs(p.x)*sin(clock*5.6+seed.w)*.36;
          p+=vec3(-43.+seed.x+sin(clock*.063)*66.,31.+seed.y+sin(clock*.49+seed.w)*2.,-137.-seed.z);
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
        fragmentShader: 'void main(){gl_FragColor=vec4(.276,.22,.171,1.);}',
      })
    )
    this.flock.frustumCulled = false
    scene.add(this.flock)
  }
  draw(forms: Formation[], t: number, camera: T.Camera) {
    // A cohort owns the same twelve plumes for the entire battle. Packing only moving
    // formations would re-seed every later dust cloud whenever one group stopped.
    const dt = t - this.stamp
    const ease = dt < 0 || dt > 0.35 ? 1 : 1 - Math.exp(-dt * 4.8)
    this.stamp = t
    this.breeze(camera, t)
    let n = 0
    for (const f of forms) {
      const active =
        f.hp > 0 &&
        (shore(f.x, f.z) > 1 || ground(f.x, f.z) > waterLevel(f.x) + 0.7) &&
        (f.moving || (f.fighting !== null && f.phase !== 'volley'))
      const power = active
        ? (f.kind === 4 ? 1.14 : 0.76) * Math.sqrt(f.hp * 0.01) * (f.phase === 'melee' ? 0.39 : 1)
        : 0
      const weight = this.amount[f.id] + (power - this.amount[f.id]) * ease
      this.amount[f.id] = weight
      const y = ground(f.x, f.z)
      this.origins.setXYZW(n++, f.x, y, f.z, weight)
    }
    this.dust.geometry.instanceCount = n * 12
    this.origins.needsUpdate = true
    this.blades.visible = camera.position.y - ground(camera.position.x, camera.position.z) < 12
    for (const mesh of [this.dust, this.blades, this.flock]) mesh.material.uniforms.clock.value = t
  }
}
