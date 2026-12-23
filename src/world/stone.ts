import * as T from 'three'
import { foreground, ground, haze, random } from './common'
import { RADIUS } from '../game/shared'
import { channel, crossings, breadth, shore, span, waterLevel } from '../game/river'
import { landmarks, port, arch } from './landmarks'
import { deckHeight } from './relief'
import { sections } from './sections'

// Build shared vertex buffers for architecture, broken columns, walls and outcroppings.
export function architecture(scene: T.Scene, shadow: CanvasRenderingContext2D, texture: T.Texture) {
  const rng = random(19)
  const cube = new T.BoxGeometry(),
    column = new T.CylinderGeometry(0.45, 0.5, 1, 12)
  const rock = new T.DodecahedronGeometry(0.5, 0)
  // Crags use the same limestone strata but vary in outline, aspect and tilt.
  const shelves = Array.from({ length: 5 }, (_, i) => {
    const g = new T.IcosahedronGeometry(0.54, 2),
      points = g.attributes.position
    for (let j = 0; j < points.count; j++) {
      const x = points.getX(j),
        y = points.getY(j),
        z = points.getZ(j)
      const s =
        1 +
        0.134 * Math.sin(x * 11 + i * 32 + z * 5) * Math.cos(z * 9 + y * 6 + i * 6) +
        0.104 * Math.sin(y * 17 + i + x * 1.8)
      points.setXYZ(j, x * s, Math.tanh(y * 2) * 0.51 + 0.048 * Math.sin(x * 13 + z * 7 + i), z * s)
    }
    g.computeVertexNormals()
    return g
  })
  const textures: number[] = []
  const vert: number[] = [],
    colors: number[] = [],
    normals: number[] = [],
    indices: number[] = []
  const v = new T.Vector3()
  const matrix = new T.Matrix4(),
    normal = new T.Matrix3(),
    rot = new T.Quaternion()
  const pos = new T.Vector3(),
    scale = new T.Vector3(),
    angle = new T.Euler()
  function build(
    shape: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tone = 1,
    yaw = 0,
    roll = 0,
    pitch = 0,
    roof: boolean | number = false
  ) {
    const stone = shape === rock
    if (stone && w > 6) shape = shelves[Math.floor(Math.abs(x + z) * 7) % shelves.length]
    rot.setFromEuler(angle.set(pitch, yaw, roll, 'YXZ'))
    matrix.compose(pos.set(x, y, z), rot, scale.set(w, h, d))
    normal.getNormalMatrix(matrix)
    const p = shape.attributes.position,
      n = shape.attributes.normal,
      offset = vert.length / 3
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix)
      vert.push(v.x, v.y, v.z)
      textures.push(stone ? 1 : 0)
      v.fromBufferAttribute(n, i).applyMatrix3(normal).normalize()
      normals.push(v.x, v.y, v.z)
      if (typeof roof === 'number')
        colors.push(
          (((roof >> 16) & 255) * tone) / 255,
          (((roof >> 8) & 255) * tone) / 255,
          ((roof & 255) * tone) / 255
        )
      else if (roof) colors.push(0.62 * tone, 0.305 * tone, 0.17 * tone)
      else colors.push(0.77 * tone, 0.69 * tone, 0.55 * tone)
    }
    if (shape.index) for (const i of shape.index.array) indices.push(offset + i)
    else for (let i = 0; i < p.count; i++) indices.push(offset + i)
  }
  function drop(x: number, z: number, w: number, l: number) {
    shadow.save()
    shadow.translate(x, z)
    shadow.rotate(0.43)
    shadow.fillStyle = '#0006'
    shadow.fillRect(-w / 2, -0.5, w, l * 1.48)
    shadow.restore()
  }
  // Aqueduct cut from a sequence of curved voussoirs.
  for (let i = -19; i < 21; i++) {
    const x = 21 * i,
      z = -455
    const base = Math.min(50, ground(x, z) - 12)
    const y = 51
    build(cube, x, (y + base) / 2, z, 5.2, y - base, 6.4, 0.84)
    build(cube, x, y - 0.52, z, 6.1, 1.25, 7, 1)
    build(cube, x, y + 5, z, 5.25, 10, 6, 0.91)
    for (let j = 0; j < 16; j++) {
      const a = ((j + 0.5) * Math.PI) / 16
      build(
        cube,
        x + 10.5 + Math.cos(a) * 9.16,
        y + Math.sin(a) * 9.16,
        z,
        3.8,
        2.06,
        6.05,
        0.88 + 0.18 * rng(),
        0,
        a
      )
    }
    build(cube, x + 10.5, y + 9, z, 21, 3.2, 6.12, 0.93)
    build(cube, x + 10.5, y + 11, z, 21, 1.08, 6.95, 1.04)
    build(cube, x + 10.5, y + 12.5, z, 21, 2.05, 6, 0.76)
    build(cube, x + 10.5, y + 13.75, z, 21, 0.66, 6.46, 1)
    drop(x, z, 6.5, 22)
  }
  function villa(x: number, z: number, s: number) {
    const y = ground(x, z)
    const w = s * 1.42,
      h = s * (0.53 + 0.7 * rng())
    build(cube, x, y + h * 0.45 - 5, z, w, h + 10, s, 0.68 + 0.34 * rng())
    drop(x, z, w, h)
    for (const side of [-1, 1]) {
      build(
        cube,
        x,
        y + h * 0.95 + s * 0.085,
        z + side * s * 0.258,
        w + 0.85,
        0.83,
        s * 0.59,
        0.9 + 0.13 * rng(),
        0,
        0,
        0.35 * side,
        true
      )
      for (const off of [-0.3, 0, 0.3])
        build(cube, x + w * off, y + h * 0.6, z + side * s * 0.501, s * 0.112, h * 0.21, 0.2, 0.23)
    }
  }
  function temple(x: number, z: number, y: number, s: number) {
    build(cube, x, y - 9, z, 28 * s, 18, 23 * s, 0.8)
    for (let j = 0; j < 3; j++) build(cube, x, y + j * 0.6 * s, z, (28 - j) * s, 0.58 * s, (23 - j) * s, 1)
    for (let k = 0; k < 7; k++)
      for (const row of [-1, 1]) {
        const a = x + (k - 3) * 3.7 * s,
          b = z + row * 8.4 * s
        build(column, a, y + 7 * s, b, 1.8 * s, 11 * s, 1.8 * s, 1.14)
        build(cube, a, y + 12 * s, b, 2.25 * s, 1.1 * s, 2.25 * s)
      }
    build(cube, x, y + 6 * s, z, 18 * s, 12 * s, 12 * s, 0.58)
    build(cube, x, y + 13.6 * s, z, 26 * s, 2.4 * s, 20 * s)
    for (let j = 0; j < 12; j++)
      build(cube, x, y + (14.8 + j * 0.31) * s, z, (25 - j * 2) * s, 0.34 * s, 20 * s)
    for (const k of [-1, 1])
      build(cube, x + k * 6.6 * s, y + 16.6 * s, z, 14.3 * s, 0.8 * s, 21 * s, 0.9, 0, -k * 0.31, 0, true)
  }
  function village(x: number, z: number, w: number, d: number, n: number) {
    for (let j = 0; j < n; j++) {
      const a = x + w * (rng() - 0.5),
        b = z + d * (rng() - 0.5)
      if (Math.hypot(a, b) < RADIUS + 10 || shore(a, b) < 18 || (a > 418 && b > 28 && b < 290)) continue
      villa(a, b, 4.6 + 8 * rng())
    }
  }
  village(-216, -472, 219, 109, 205)
  village(-305, -396, 102, 88, 54)
  village(-345, 309, 108, 83, 59)
  village(156, 496, 146, 100, 76)
  village(317, -392, 131, 154, 99)
  village(362, 303, 96, 100, 74)
  for (const [x, z, k] of [
    [-218, -480, 1.94],
    [124, 492, 1.48],
    [236, -439, 1.43],
    [-391, 253, 1.36],
    [357, 321, 1.04],
  ]) {
    temple(x, z, ground(x, z) + 6, k)
  }
  landmarks(build)
  const mirrored = indices.length
  port(build)
  const vault = arch(0.415, 0.843)
  for (const x of crossings) {
    const z = channel(x),
      y = waterLevel(x)
    const length = Math.ceil(breadth(x)) + 14
    for (let k = -2; k < 2; k++)
      build(vault, x, y - 0.25, z + k * 10 + 5, 10.02, 2.87, span * 2, 0.67, Math.PI / 2)
    for (let j = -length; j < length; j++) {
      const mid = z + j + 0.5
      const top = deckHeight(mid, x) + 0.04
      const tilt = deckHeight(mid - 0.5, x) - deckHeight(mid + 0.5, x)
      build(cube, x, top - 0.327, mid, span * 2.08, 0.65, 1.01, 0.91 + rng() * 0.027, 0, 0.006, tilt)
      if (j >= 20 || j < -20) build(cube, x, top - 2.7, mid, span * 2, 4.59, 1.04, 0.74)
    }
    // Alternating courses in two low stone parapets. The road across the
    // crown is part of the ground mesh and carries troops at full speed.
    for (let side of [-1, 1]) {
      const a = x + side * span
      for (let i = -length; i < length; i += 2.15) {
        const h = deckHeight(z + i, a)
        build(cube, a, h + 0.24, z + i, 0.68, 0.69, 2.14, rng() * 0.22 + 0.83)
        build(cube, a, h + 0.69, z + i, 0.82, 0.18, 2.16, 1.06)
      }
      for (let j = -2; j <= 2; j++) {
        const b = z + j * 10
        build(cube, a, (deckHeight(b, a) + y) / 2 - 0.5, b, 1.66, 4.12, 1.95, 0.75)

        build(column, a, deckHeight(b, a) + 0.56, b, 1.37, 1.12, 1.37, 1)
        build(cube, a, deckHeight(b, a) + 1.14, b, 1.47, 0.27, 1.47, 1.08)
        if (j < 2)
          for (let k = 0; k < 11; k++) {
            const t = (Math.PI * (k + 0.5)) / 11,
              v = b + 5 + Math.cos(t) * 4.41
            build(
              cube,
              a + side * 0.21,
              y - 0.21 + Math.sin(t) * 2.63,
              v,
              1.09,
              0.62,
              0.84 + 0.51 * Math.sin(t),
              0.87 + 0.16 * rng(),
              0,
              0,
              Math.atan2(0.61 * Math.cos(t), Math.sin(t))
            )
          }
      }
      for (const dz of [-1, 1]) {
        const b = z + dz * (length - 1)
        build(cube, a, deckHeight(b, a) + 0.78, b, 1.58, 2.38, 1.5, 0.91)
        build(cube, a, deckHeight(b, a) + 2, b, 1.94, 0.29, 1.87, 1.1)
      }
    }
  }
  const mirroredEnd = indices.length
  for (const [x, z, n] of [
    [-117, 14, 4],
    [119, 2, 3],
    [211, -95, 7],
    [-227, 88, 5],
    [-38, -41, 4],
    [-206, -128, 6],
    [32, 205, 5],
    [215, 274, 5],
    [-278, 212, 6],
    [285, -178, 6],
    [-84, -247, 5],
  ]) {
    for (let i = 0; i < n; i++) {
      const a = x + i * 4,
        b = z + i * 1.1,
        y = ground(a, b)
      const h = i < 2 ? 8 : 1 + rng() * 6
      build(cube, a, y - 0.25, b, 2.32, 1.8, 2.32, 0.94)
      build(column, a, y + h / 2 + 0.45, b, 1.6, h, 1.6, 1.07)
      if (i < 2) {
        build(cube, a, y + h + 0.5, b, 2.23, 0.7, 2.23)
        build(cube, a, y + h + 1.14, b, 4.2, 0.8, 1.94, 0.92, 0.25)
      }
      drop(a, b, 1.9, h)
    }
  }
  for (let i = 0; i < 1980; i++) {
    const a = rng() * Math.PI * 2,
      r = 24 + rng() * 544,
      x = r * Math.sin(a),
      z = r * Math.cos(a)
    if (shore(x, z) < 1 || (x > 411 && z > 37 && z < 305)) continue
    const s = r > RADIUS + 10 ? 1 + rng() ** 2 * 17 : 0.17 + rng() ** 5 * 1.48
    build(rock, x, ground(x, z) - 0.04, z, s * 1.4, s * 0.72, s, 0.65 + rng() * 0.42, rng() * 4, rng() * 0.53)
    if (r < RADIUS + 25) drop(x, z, s, 0.47 * s)
  }
  for (let i = 0; i < 1030; i++) {
    const x = (rng() - 0.5) * 940
    if (crossings.some((c) => Math.abs(x - c) < 14)) continue
    const z = channel(x) + (rng() < 0.5 ? -1 : 1) * (breadth(x) + rng() * 5 - 2.4)
    const s = 0.13 + 1.1 * rng() ** 4
    build(rock, x, ground(x, z) - 0.035, z, s * 1.5, s * 0.68, s, 0.57 + rng() * 0.51, rng() * 4)
  }
  for (let j = 0; j < 170; j++) {
    const x = -512 + 83 * rng(),
      side = rng() > 0.5 ? -1 : 1
    const z = channel(x) + side * (breadth(x) + 4 + Math.pow(rng(), 1.5) * 63)
    const s = 5 + rng() * 19
    build(rock, x, ground(x, z), z, s, 7 + rng() * 26, s * 1.13, 0.46 + 0.34 * rng(), rng(), rng() * 0.46)
  }
  // Limestone headland behind the anchorage.
  for (let i = 0; i < 142; i++) {
    const x = 647 + 41 * rng(),
      z = 70 + rng() * 219
    const s = 6 + 7 * rng()
    build(
      rock,
      x,
      ground(x, z) + 0.27 * s,
      z,
      s * 1.71,
      s * 1.11,
      s * 1.97,
      0.64 + rng() * 0.21,
      rng() * 5,
      0.51 * rng()
    )
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vert, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geo.setAttribute('albedo', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('stone', new T.Uint8BufferAttribute(textures, 1))
  geo.setIndex(indices)
  const masonry = new T.ShaderMaterial({
    uniforms: { textureSheet: { value: texture } },
    vertexShader: `
      attribute vec3 albedo;
      attribute float stone;
      varying float weathering;
      varying vec3 wp,rgb;
      void main(){
        wp=position;
        weathering=stone;
        float sun=max(0.,dot(normal,normalize(vec3(.43,.52,-.85))));
        rgb=albedo*(vec3(.52,.494,.51)+vec3(.79,.685,.51)*sun+normal.y*.1);
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 wp,rgb;
      varying float weathering;
      uniform sampler2D textureSheet;
      ${haze}
      void main(){
        ${foreground}
        float d=distance(cameraPosition,wp);
        float detail=1.-smoothstep(28.,181.,d);
        vec2 st=vec2(wp.x+wp.z,wp.y*1.88);
        vec2 joint=fract(st+vec2(.5*floor(st.y),0.));
        float courses=1.-.16*detail*(1.-smoothstep(.012,.089,min(joint.x,joint.y)));
        vec3 p=fract(floor(wp*5.11)*vec3(.103,.213,.317));
        p+=dot(p,p.yxz+22.22);
        courses+=.081*detail*(fract(p.x*(p.z+p.y))-.5);
        vec3 color=rgb*courses;
        if(weathering>.5){
          vec2 uv=vec2(wp.x+wp.z*.71,wp.y-.15*wp.x+.28*wp.z);
          float grain=texture2D(textureSheet,uv*.073).r;
          float shale=texture2D(textureSheet,uv*vec2(.013,.085)).g;
          float stratum=.5+.5*sin((wp.y+.21*wp.z-.102*wp.x)*3.48+shale*3.52);
          float weather=.49+.58*grain+.37*shale+.16*stratum;
          color=rgb*weather*vec3(.894,.932,1.);
          color*=mix(vec3(.42,.447,.46),vec3(1.),smoothstep(.0,4.,wp.y+.006*wp.x-1.25));
        }
        gl_FragColor=vec4(haze(color,wp),1.);
      }`,
  })
  scene.add(...sections(geo, masonry, 128))

  // The glint pass shares the main vertex buffers. Only ships, quays
  // and bridge masonry are drawn, mirrored across the sloping water plane.
  const reflection = new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader: `
      attribute vec3 albedo;
      varying vec3 tint;
      varying float depth;
      void main(){
        depth=position.y+.006*position.x-1.25;
        vec3 p=position-2.*depth*vec3(.006,1.,0.)/1.000036;
        tint=albedo*(.45+.68*max(0.,dot(normal,normalize(vec3(.43,.52,-.85)))));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying float depth;
      void main(){if(depth<.005)discard;gl_FragColor=vec4(tint,1.);}`,
  })
  return new T.Scene().add(...sections(geo, reflection, 96, mirrored, mirroredEnd, true))
}
