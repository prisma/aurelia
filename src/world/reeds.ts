import * as T from 'three'
import { breadth, bridgeOffset, channel, ford, waterLevel } from '../game/river'
import { ground, haze, instance, random } from './common'

// Rushes follow the damp margin, leaving the gravel crossings open. Their
// shadows stay on the bank as the blades taper out beyond the middle distance.
export function reeds(scene: T.Scene, light: CanvasRenderingContext2D) {
  const randomValue = random(364)
  const beds: { box: T.Box3; positions: Float32Array; directions: Float32Array; active: boolean }[] = []
  const point = new T.Vector3()
  const starts: number[] = [],
    directions: number[] = []
  light.save()
  for (const side of [-1, 1]) {
    for (let bend = -445; bend < 408; bend += 5 + randomValue() * 11) {
      const first = starts.length
      const box = new T.Box3()
      const density = 0.6 + randomValue()
      const tilt = randomValue() * 2 - 1
      for (let k = 0; k < Math.floor(density * 24); k++) {
        const x = bend + (randomValue() + randomValue() - 1) * 10 * density
        if (bridgeOffset(x) < 11.2 || ford(x) > 0.35) continue
        const z =
          channel(x) +
          side * (breadth(x) + 0.45 + (x - bend) * tilt * 0.104 + (randomValue() + randomValue() - 1) * 2.88)
        const y = ground(x, z),
          depth = y - waterLevel(x)
        if (depth < -0.21 || depth > 1.12) continue
        const scale = (0.34 + randomValue() * 0.62) * density
        const angle = randomValue() * Math.PI * 2
        box.expandByPoint(point.set(x, y, z))
        starts.push(x, y - 0.077, z, scale)
        directions.push(Math.sin(angle), Math.cos(angle), 0.7 + randomValue() * 0.46, randomValue())
        light.fillStyle = '#16200f43'
        light.beginPath()
        light.ellipse(x - 0.36 * scale, z + 0.57 * scale, 1.27 * scale, 0.44 * scale, -1.04, 0, 2 * Math.PI)
        light.fill()
      }
      if (first < starts.length)
        beds.push({
          box: box.expandByScalar(2.6),
          positions: new Float32Array(starts.slice(first)),
          directions: new Float32Array(directions.slice(first)),
          active: false,
        })
    }
  }
  light.restore()
  const points: number[] = [],
    shape: number[] = [],
    index: number[] = []
  // Curved tapering leaves on the outside, tall seed-bearing stalks at the centre.
  for (let i = 0; i < 14; i++) {
    const a = i * 2.39996,
      dx = Math.sin(a),
      dz = Math.cos(a)
    const tall = i < 3
    const lean = tall ? 0.11 : 0.22 + randomValue() * 0.46
    const h = tall ? 1.03 + 0.22 * randomValue() : 0.44 + randomValue() * 0.51
    const tone = randomValue()
    const strip = (y: number, offset: number, w: number, head = 0) => {
      for (const side of [-1, 1]) {
        points.push(dx * offset + dz * w * side, y, dz * offset - dx * w * side)
        shape.push(tone, head)
      }
      const j = points.length / 3 - 4
      if (y > 0) index.push(j, j + 1, j + 2, j + 1, j + 3, j + 2)
    }
    strip(0, lean * 0.21, tall ? 0.014 : 0.064)
    strip(h * 0.6, lean * 0.5, tall ? 0.014 : 0.047)
    if (tall) strip(h * 0.86, lean * 0.76, 0.033, 1)
    strip(h, lean, tall ? 0.014 : 0, +tall)
  }
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('tint', new T.Float32BufferAttribute(shape, 2))
  instance(g, 'start', starts, 4)
  instance(g, 'direction', directions, 4)
  g.setIndex(index)
  g.instanceCount = 0
  const clock = { value: 0 }
  const plants = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: { clock },
      side: T.DoubleSide,
      vertexShader: `
    attribute vec4 start,direction;
    attribute vec2 tint;
    varying vec3 shade;
    uniform float clock;
    ${haze}
    void main(){
      float d=distance(cameraPosition,start.xyz);
      float f=(1.-smoothstep(119.,313.,d))*smoothstep(.52,1.66,d);
      if(f<.01){gl_Position=vec4(2.,2.,2.,1.);shade=vec3(0.);return;}
      vec3 p=position;
      p.xz=mat2(direction.x,direction.y,-direction.y,direction.x)*p.xz;
      float wave=sin(dot(start.xz,vec2(.81,.33))+clock*1.89+direction.w);
      p.x+=p.y*p.y*(.11+.088*wave);
      vec3 wp=start.xyz+p*start.w*f;
      vec3 leaf=mix(vec3(.185,.246,.066),vec3(.66,.586,.211),tint.x);
      leaf=mix(leaf,vec3(.88,.61,.27),tint.y);
      shade=haze(leaf*(.53+.73*p.y)*direction.z,wp);
      gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
    }`,
      fragmentShader: `varying vec3 shade;void main(){gl_FragColor=vec4(shade,1.);}`,
    })
  )
  plants.frustumCulled = false
  scene.add(plants)
  const view = new T.Frustum()
  const matrix = new T.Matrix4()
  const pos = g.getAttribute('start') as T.InstancedBufferAttribute
  const dir = g.getAttribute('direction') as T.InstancedBufferAttribute
  plants.visible = false
  // Keep a single instanced draw. Repack only when a whole bed enters or
  // leaves view, with room for the sway and the last few fading blades.
  return (camera: T.Camera, t: number) => {
    clock.value = t
    view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    let dirty = false
    for (const bed of beds) {
      const active = bed.box.distanceToPoint(camera.position) < 313 && view.intersectsBox(bed.box)
      if (bed.active !== active) dirty = true
      bed.active = active
    }
    if (!dirty) return
    let n = 0
    for (const bed of beds)
      if (bed.active) {
        pos.array.set(bed.positions, n)
        dir.array.set(bed.directions, n)
        n += bed.positions.length
      }
    g.instanceCount = n / 4
    plants.visible = n > 0
    if (n) pos.needsUpdate = dir.needsUpdate = true
  }
}
