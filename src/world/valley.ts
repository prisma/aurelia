import * as T from 'three'
import { CORPS, RADIUS, distance, home } from '../game/shared'
import { canvas, ground, haze, instance, mapped, random, type Assets } from './common'
import { architecture } from './stone'
import { Landscape } from './landscape'
import { Section } from './sections'
import { reeds } from './reeds'
import { roads, farms, fields, extent } from './countryside'
import { gridStep, halfGrid, bed } from './relief'
import { shore, crossings, channel, breadth } from '../game/river'

function heavens(sky: T.Texture) {
  const globe = new T.Mesh(
    new T.SphereGeometry(1590, 40, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { sky: { value: sky } },
      vertexShader: `
    varying vec3 dir;
    void main(){
      dir=position;
      gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
      gl_Position.z=gl_Position.w;
    }`,
      fragmentShader: `
    uniform sampler2D sky;
    varying vec3 dir;
    void main(){
      vec3 d=normalize(dir);
      float u=fract(atan(d.x,-d.z)/6.283185+.23);
      u=1.-abs(u*2.-1.);
      float v=asin(d.y)*1.05+.129;
      vec3 rgb=texture2D(sky,vec2(u,v)).rgb;
      float alignment=max(0.,dot(normalize(vec3(.42,.255,-1.)),d));
      rgb+=vec3(1.,.69,.30)*pow(alignment,65.)*.13;
      gl_FragColor=vec4(mix(vec3(.92,.758,.565),rgb,smoothstep(.0,.08,v)),1.);
    }`,
    })
  )
  globe.frustumCulled = false
  // Render the sky behind the land, including the peaks on the horizon.
  globe.renderOrder = 4
  return globe
}

function land(scene: T.Scene, renderer: T.WebGLRenderer, soil: T.Texture, light: T.Texture, cover: T.Texture) {
  // Shared indexed patches let the frustum reject terrain behind the lens.
  // All patches take normals from one surface, with no seams along the edges.
  const steps = 600
  const shape = new T.PlaneGeometry(2, 2, steps, steps)
  shape.rotateX(-Math.PI / 2)
  const pos = shape.attributes.position
  const bank = new Float32Array(pos.count)
  function warp(i: number) {
    const v = (i - steps * 0.5) * gridStep
    return v + Math.sign(v) * 0.066 * Math.max(0, Math.abs(v) - halfGrid) ** 2
  }
  for (let i = 0; i < pos.count; i++) {
    const x = warp(i % (steps + 1)),
      z = warp(Math.floor(i / (steps + 1)))
    pos.setXYZ(i, x, bed(x, z), z)
    bank[i] = shore(x, z)
  }
  shape.setAttribute('bank', new T.BufferAttribute(bank, 1))
  shape.computeVertexNormals()
  // Cloud shadows and broad soil tones are tied to the ground grid. Bake the
  // exact shader once for the entire map. Retain small-scale grain per pixel.
  const noise = `
      float hash(vec2 p){
        vec3 h=fract(p.xyx*.1031);
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      float noise(vec2 v){
        vec2 p=floor(v),u=fract(v);
        u=u*u*(3.-2.*u);
        return mix(mix(hash(p),hash(p+vec2(1.,0.)),u.x),mix(hash(p+vec2(0.,1.)),hash(p+1.),u.x),u.y);
      }
`
  const region = `
    vec2 p=position.xz;
    region=vec4(noise(p*.056)+noise(p*.151)*.39, noise(p*.011)+.28*noise(p*.024), noise(p*.009+87.), noise(p*.122));`
  const side = steps + 1
  const cell = `ivec2(gl_VertexID % ${side},gl_VertexID / ${side})`
  const atlas = renderer.extensions.has('EXT_color_buffer_float')
    ? new T.WebGLRenderTarget(side, side, {
        type: T.FloatType,
        depthBuffer: false,
        minFilter: T.NearestFilter,
        magFilter: T.NearestFilter,
      })
    : null
  if (atlas) {
    const grid = new T.BufferGeometry()
    grid.setAttribute('position', pos)
    const dots = new T.Points(
      grid,
      new T.ShaderMaterial({
        vertexShader: `
        ${noise}
        varying vec4 region;
        void main(){
          ${region}
          gl_PointSize=1.;
          gl_Position=vec4((vec2(${cell})+.5)*2./${side}.-1.,0.,1.);
        }`,
        fragmentShader: 'varying vec4 region; void main(){gl_FragColor=region;}',
      })
    )
    dots.frustumCulled = false
    const pass = new T.Scene().add(dots)
    const camera = new T.Camera()
    const bake = () => {
      renderer.setRenderTarget(atlas)
      renderer.render(pass, camera)
      renderer.setRenderTarget(null)
    }
    bake()
    renderer.domElement.addEventListener('webglcontextrestored', bake)
  }
  const mat = new T.ShaderMaterial({
    uniforms: {
      soil: { value: soil },
      light: { value: light },
      fields: { value: cover },
      tones: { value: atlas?.texture },
    },
    vertexShader: `
      varying vec3 wp;
      varying vec3 n;
      attribute float bank;
      varying float edge;
      ${atlas ? 'uniform highp sampler2D tones;' : noise}
      varying vec4 region;
      void main(){
        wp=position;
        n=normal;
        edge=bank;
        ${atlas ? `region=texelFetch(tones,${cell},0);` : region}
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec3 wp;
      varying vec3 n;
      uniform sampler2D soil;
      uniform sampler2D light,fields;
      varying float edge;
      ${haze}
      ${noise}
      varying vec4 region;
      void main(){
        vec2 p=wp.xz;
        vec2 atlas=wp.xz*vec2(1.,-1.)/${extent * 2}.+.5;
        vec3 lm=texture2D(light,atlas).rgb;

        float m=region.x+noise(p*.51)*.18;
        vec3 field=texture2D(fields,atlas+vec2(m-.69,region.w-.5)*.0041).rgb;
        float wave=region.y+.06*m;
        float road=smoothstep(.02,.67,lm.r-lm.g+m*.24-.21);
        vec3 grass=texture2D(soil,p*.093).rgb;
        vec3 longGrass=texture2D(soil,p*.0125).rgb;
        vec3 albedo=(grass*.83+longGrass*.65-vec3(.235,.221,.134));
        float steppe=smoothstep(.36,1.07,wave+m*.27-.21);
        albedo*=mix(vec3(.67,.854,.76),vec3(1.33,1.135,1.03),steppe);
        vec3 crop=field*vec3(1.13,.98,.91)*(.55+.53*grass.g+.28*m);
        float cropWeight=smoothstep(.038,.225,length(field-.6));
        albedo=mix(albedo,crop,cropWeight*(.34+.33*m));
        float sand=1.-smoothstep(.4,4.8,edge+4.*(m-.73));
        float wet=1.-smoothstep(-.51,1.65,edge+1.4*(m-.72));
        vec3 shingle=mix(vec3(.647,.543,.383),vec3(.32,.332,.306),wet);
        albedo=mix(albedo,shingle*(.71+.42*m+.24*(grass.r-.55)),sand);
        vec3 dirt=vec3(.75,.579,.376)+.47*(grass.r-.546)+.21*(m-.75);
        albedo=mix(albedo,dirt,road*.92);
        float exposure=clamp(dot(n,normalize(vec3(.43,.52,-.85))),.0,1.);
        float cloud=smoothstep(.16,.67,region.z+m*.09);
        vec3 rgb=albedo*(.735+.84*exposure)*mix(vec3(.61,.677,.747),vec3(1.12,1.04,.93),cloud);
        rgb*=.86+.19*m;
        rgb*=mix(vec3(.42,.475,.59),vec3(1.),lm.r);
        vec3 crag=mix(vec3(.31,.255,.188),vec3(.612,.51,.413),m)*(.57+.38*exposure+.68*(grass.r-.38));
        rgb=mix(rgb,crag,smoothstep(.027,.26,1.-n.y)*.89);
        gl_FragColor=vec4(haze(rgb,wp),1.);
      }
    `,
  })
  const patch = steps / 10
  for (let row = 0; row < steps; row += patch)
    for (let col = 0; col < steps; col += patch) {
      const geo = new T.BufferGeometry()
      geo.attributes = shape.attributes
      const ix: number[] = []
      const box = new T.Box3()
      const point = new T.Vector3()
      for (let z = row; z <= row + patch; z++)
        for (let x = col; x <= col + patch; x++) {
          const a = z * (steps + 1) + x,
            b = a + steps + 1
          box.expandByPoint(point.fromBufferAttribute(pos, a))
          if (x < col + patch && z < row + patch) ix.push(a, b, a + 1, b, b + 1, a + 1)
        }
      geo.boundingBox = box
      geo.boundingSphere = box.getBoundingSphere(new T.Sphere())
      geo.setIndex(ix)
      scene.add(new Section(geo, mat))
    }
}

function woods(scene: T.Scene, trees: T.Texture, c: CanvasRenderingContext2D) {
  const rng = random(239)
  const origins: number[] = [],
    info: number[] = []
  const spawnSites = [2, 3, 4, 5].flatMap((n) =>
    Array.from({ length: n }, (_, i) => CORPS.map((_, j) => home(i, n, j))).flat()
  )
  const add = (x: number, z: number, kind: number, h: number) => {
    const radius = Math.hypot(x, z)
    if (radius < RADIUS && spawnSites.some((p) => distance({ x, z }, p) < 26)) return
    if (radius > RADIUS - 12 && (x - 482) ** 2 / 44 ** 2 + (z + 81) ** 2 / 59 ** 2 < 1.12) return
    if (shore(x, z) < 2.1 || (x > 414 && z > 50 && z < 300)) return
    const wide = kind < 2
    const width = h * (wide ? 1 : 0.223) * (0.86 + 0.29 * rng())
    origins.push(x, ground(x, z) - 0.33, z, h)
    info.push(width, kind, 0.78 + 0.32 * rng(), rng())
    c.save()
    c.translate(x, z)
    c.rotate(0.43)
    c.fillStyle = '#0006'
    c.beginPath()
    c.ellipse(0, h * 0.68, width * 0.44, h * 0.84, 0, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#0005'
    c.beginPath()
    c.ellipse(0, h * 0.08, width * 0.27, width * 0.28, 0, 0, Math.PI * 2)
    c.fill()
    c.restore()
  }
  for (let i = 0; i < 566; i++) {
    const a = rng() * Math.PI * 2,
      r = RADIUS + rng() * 182
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r
    const kind = rng()
    for (let j = 0; j < 16; j++) {
      const dx = x + (rng() - 0.5) * 48,
        dz = z + (rng() - 0.5) * 48
      if (Math.hypot(dx, dz) < RADIUS - 8) continue
      const k = kind < 0.38 ? 2 + Math.floor(rng() * 3) : kind < 0.72 ? 0 : 1
      add(dx, dz, k, (0.45 + rng()) * (k === 1 ? 6 : 12))
    }
  }
  for (let i = 0; i < 154; i++) {
    const x = rng() * 812 - 406,
      z = rng() * 812 - 406
    if ((Math.abs(x) < 91 && Math.abs(z) < 375) || Math.hypot(x, z) > 430) continue
    const k = rng() > 0.45 ? 2 + Math.floor(rng() * 3) : 1
    for (let j = 0; j < 2 + rng() * 6; j++) {
      add(x + (rng() - 0.5) * 17, z + (rng() - 0.5) * 17, k, (k === 1 ? 3.4 : 7) * (0.47 + rng() * 0.79))
    }
  }
  for (const [x, z] of [
    [-71, -82],
    [165, -49],
    [-178, 68],
    [-58, 114],
    [206, 103],
    [-153, -151],
    [85, -118],
    [92, 176],
  ]) {
    add(x, z, 0, 11)
    add(x - 5, z - 2, 0, 7.8)
    add(x + 4, z, 3, 10)
  }
  // Cypresses mark the approaches to the stone crossings and the villas.
  for (const [x, z0, z1] of [
    [-154, -256, -136],
    [-154, -27, 15],
    [76, -21, 19],
    [76, 88, 128],
    [249, 77, 162],
  ]) {
    for (let z = z0; z < z1; z += 10.6)
      for (const side of [-1, 1])
        if (rng() > 0.18) add(x + side * (10 + rng()), z, 2 + Math.floor(rng() * 3), 7 + rng() * 6)
  }
  for (let i = 0; i < 282; i++) {
    const x = rng() * 936 - 468,
      side = rng() < 0.5 ? -1 : 1
    const z = channel(x) + side * (breadth(x) + 3 + Math.pow(rng(), 2) * 14)
    if (Math.abs(x) < 72 || crossings.some((c) => Math.abs(c - x) < 22)) continue
    add(x, z, 1, 2.3 + rng() * 5.2)
    if (rng() > 0.81) add(x - 4, z + 2.7, 0, 6.4 + rng() * 5)
  }
  // Orchard rows and dark umbrella pines break the edges of the fields.
  for (const [cx, cz, w, d, a, crop] of fields) {
    const co = Math.cos(a),
      si = Math.sin(a)
    for (let i = 0; i < (crop === 1 ? 4 : 1); i++)
      for (let j = 0; j < w / 8.6; j++) {
        if (rng() < (crop === 1 ? 0.11 : 0.57)) continue
        const dx = j * 8.6 - w * 0.42 + rng(),
          dz = d * (-0.45 + i * 0.23) + rng() * 1.45
        add(
          cx + dx * co - dz * si,
          cz + dx * si + dz * co,
          crop === 1 ? 1 : rng() < 0.6 ? 1 : 3,
          (crop === 1 ? 3.5 : 5.3) * (0.85 + 0.46 * rng())
        )
      }
  }
  for (let i = 0; i < 465; i++) {
    const x = 628 + 55 * rng(),
      z = 55 + 239 * rng()
    if (ground(x, z) > 9) add(x, z, rng() < 0.44 ? 2 : 0, 6 + 14 * rng())
  }
  const g = new T.InstancedBufferGeometry()
  const quad = new T.PlaneGeometry(1, 1)
  g.index = quad.index
  g.attributes = quad.attributes
  instance(g, 'origin', origins, 4)
  instance(g, 'info', info, 4)
  g.instanceCount = origins.length / 4
  const group = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: { trees: { value: trees } },
      vertexShader: `
      attribute vec4 origin;
      attribute vec4 info;
      varying vec2 vUv;
      varying vec3 wp;
      varying float shade;
      void main(){
        float k=info.y;
        float u=mix(uv.x,1.-uv.x,step(.5,info.w));
        if(k<.5) u=u*.332;
        else if(k<1.5) u=.336+.33*u;
        else u=.688+(k-2.)*.102+u*.092;
        vUv=vec2(u,uv.y*.994+.003);
        shade=info.z*(.74+.26*uv.y);
        vec3 right=vec3(viewMatrix[0].x,0.,viewMatrix[2].x);
        vec3 back=vec3(right.z,0.,-right.x);
        float down=clamp((cameraPosition.y-origin.y)/distance(cameraPosition,origin.xyz),0.,1.);
        wp=origin.xyz+right*position.x*info.x+vec3(0.,uv.y*origin.w,0.)+back*down*down*origin.w*uv.y*.82;
        float cut=max(0.,length(cameraPosition.xz)-380.)*(1.-smoothstep(80.,160.,cameraPosition.y));
        if(length(origin.xz)>425. && distance(origin.xz,cameraPosition.xz)<cut)wp=origin.xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
      fragmentShader: `
      uniform sampler2D trees;
      varying vec2 vUv;
      varying vec3 wp;
      varying float shade;
      ${haze}
      void main(){
        if(distance(wp,cameraPosition)<4.7)discard;
        vec4 rgb=texture2D(trees,vUv);
        if(rgb.a<.38)discard;
        gl_FragColor=vec4(haze(rgb.rgb*vec3(1.05,.95,.95)*shade,wp),1.);
      }`,
    })
  )
  group.frustumCulled = false
  scene.add(group)
}
export function valley(scene: T.Scene, assets: Assets, renderer: T.WebGLRenderer) {
  const landscape = new Landscape(heavens(assets.sky))
  const shadows = canvas(2048)
  shadows.scale(1024 / extent, 1024 / extent)
  shadows.translate(extent, extent)
  shadows.fillStyle = '#fff'
  shadows.fillRect(-extent, -extent, extent * 2, extent * 2)
  roads(shadows)
  woods(scene, assets.trees, shadows)
  const breeze = reeds(scene, shadows)
  const mirrored = architecture(scene, shadows, assets.soil)
  const light = mapped(shadows),
    cover = farms()
  land(landscape.scene, renderer, assets.soil, light, cover)
  return { light, cover, mirrored, breeze, landscape }
}
