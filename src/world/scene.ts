import * as T from 'three'
import { CORPS, RADIUS, clamp, distance, within, type Point, type Formation, type Battle } from '../game/shared'
import { assets, ground, smooth, type Assets } from './common'
import { valley } from './valley'
import type { Landscape } from './landscape'
import { Section } from './sections'
import { Army } from './army'
import { Tactics } from './tactics'
import { ARRIVE, flyover, inspection, LOOSE, overview, pitchAt, reviewTime } from './flyover'
import { CameraMove, FollowCamera } from './follow'
import { film, titleShade } from './film'
import { Atmosphere } from './atmosphere'
import { River } from './water'
import { surface } from './relief'

// Apply the film's contrast and saturation where colours are produced. A
// CSS filter on the entire canvas requires another display-sized surface.
// Both transforms are affine, so they also work before normal alpha blending.
function gradeMaterials(scenes: T.Scene[], grade: T.Vector2) {
  const materials = new Set<T.ShaderMaterial>()
  for (const scene of scenes)
    scene.traverse((object) => {
      if (object instanceof T.Mesh && object.material instanceof T.ShaderMaterial)
        materials.add(object.material)
    })
  for (const material of materials) {
    material.uniforms.filmGrade = { value: grade }
    material.fragmentShader = `
      #define main surfaceColor
      ${material.fragmentShader}
      #undef main
      uniform vec2 filmGrade;
      void main(){
        surfaceColor();
        if(filmGrade.x>1.){
          vec3 c=clamp(gl_FragColor.rgb,0.,1.);
          c=c*filmGrade.x${material.blending === T.AdditiveBlending ? '' : '+.5*(1.-filmGrade.x)'};
          float luma=dot(c,vec3(.213,.715,.072));
          gl_FragColor.rgb=mix(vec3(luma),c,filmGrade.y);
        }
      }`
  }
}

export class Field {
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(45, 1, 0.18, 2720)
  renderer: T.WebGLRenderer
  private army: Army
  private air: Atmosphere
  private river: River
  private landscape: Landscape
  private sections: Section[]
  private view = new T.Frustum()
  private clip = new T.Matrix4()
  private vignette: T.Mesh
  private filmShade: T.Mesh
  private cinematic = { value: false }
  private grade = new T.Vector2(1, 1)
  tactics: Tactics
  private ray = new T.Raycaster()
  private v = new T.Vector3()
  private ndc = new T.Vector2()
  private viewport = new T.Vector2()
  private target = { x: 0, z: 0, d: 114, yaw: 0 }
  private current = { ...this.target }
  private detail = 1
  private average = 16
  private frames = 0
  private resizePending = true
  private contextLost = false
  private increaseSamples = 0
  private last = 0
  private seat = 0
  private armies = 0
  private follow = new FollowCamera()
  private flight = new CameraMove()
  private watching = false
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')
  static async create(canvas: HTMLCanvasElement) {
    const textures = await assets()
    const field = new Field(canvas, textures)
    // Compile the tactics and combat effects before the review. Otherwise
    // the first visible ring or volley compiles on a live battle frame.
    await Promise.all([
      field.renderer.compileAsync(field.scene, field.camera),
      field.renderer.compileAsync(field.landscape.scene, field.camera),
    ])
    field.prepareCommand()
    return field
  }
  constructor(canvas: HTMLCanvasElement, textures: Assets) {
    // The battlefield covers every pixel. Request an opaque drawing buffer
    // from the browser itself so the compositor can skip background blending.
    const context = canvas.getContext('webgl2', {
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    })
    if (!context) throw new Error('WebGL 2 is required')
    this.renderer = new T.WebGLRenderer({ canvas, context })
    this.scene.fog = new T.FogExp2(0xedd9b9, 0.0021)
    const groundMap = valley(this.scene, textures, this.renderer)
    this.landscape = groundMap.landscape
    this.river = new River(this.scene, textures.sky, groundMap.mirrored)
    this.sections = [...this.landscape.scene.children, ...this.scene.children].filter(
      (object) => object instanceof Section
    )
    for (const section of this.sections) section.frustumCulled = false
    this.army = new Army(this.scene, textures)
    this.air = new Atmosphere(this.scene, groundMap)
    this.tactics = new Tactics(this.scene, this.army.motion)
    gradeMaterials([this.scene, this.landscape.scene], this.grade)
    // Blend the UI contrast gradient in the battlefield buffer, avoiding a full 6K compositor layer.
    const screen = new T.PlaneGeometry(2, 2)
    const vertexShader = `
        varying vec2 p;
        void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}
      `
    this.filmShade = new T.Mesh(
      screen,
      new T.ShaderMaterial({
        transparent: true,
        premultipliedAlpha: true,
        depthTest: false,
        depthWrite: false,
        uniforms: { viewport: { value: this.viewport } },
        vertexShader,
        fragmentShader: titleShade,
      })
    )
    this.vignette = new T.Mesh(
      screen,
      new T.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: { cinematic: this.cinematic },
        vertexShader,
        fragmentShader: `
        varying vec2 p;
        uniform bool cinematic;
        void main(){
          if(cinematic){
            // The ellipse is inscribed in the follow view's letterbox.
            float r=1.414214*length((p-.5)/vec2(1.,.848));
            gl_FragColor=vec4(.07843,.05098,.01961,.56078*clamp((r-.48)/.44,0.,1.));
            return;
          }
          float edge=1.-smoothstep(-.04,.161,min(min(p.x,1.-p.x),min(p.y,1.-p.y)));
          float top=.44*(1.-smoothstep(0.,.176,1.-p.y));
          float bottom=.62*(1.-smoothstep(0.,.298,p.y));
          gl_FragColor=vec4(.056,.041,.026,top+bottom+.18*edge);
        }`,
      })
    )
    for (const overlay of [this.vignette, this.filmShade]) {
      overlay.frustumCulled = false
      overlay.visible = false
      overlay.renderOrder = 10
      this.scene.add(overlay)
    }
    const resize = () => {
      this.viewport.set(innerWidth, innerHeight)
      this.camera.aspect = innerWidth / Math.max(1, innerHeight)
      this.resizePending = true
    }
    resize()
    window.addEventListener('resize', resize)
    canvas.addEventListener('webglcontextlost', () => {
      // Retire the old texture before Three binds a replacement context.
      this.contextLost = true
      this.landscape.reset()
      this.river.reset()
    })
    canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false
      this.resizePending = true
    })
  }
  private prepareCommand() {
    // The driver can defer linking and buffer uploads until the first draw.
    // Exercise the command-only passes in one pixel before the film starts.
    const { renderer, camera } = this
    renderer.setScissor(0, 0, 1, 1)
    renderer.setScissorTest(true)
    this.tactics.draw([], new Set(), 0, this.zoom)
    this.vignette.visible = true
    this.render([], -1)
    this.landscape.drawCached(renderer, camera)
    this.vignette.visible = false
    this.tactics.reset()
    renderer.setScissorTest(false)
  }
  private render(forms: Formation[], t: number, salute?: number, letterbox = 0) {
    if (this.contextLost) return
    // Changing either canvas dimension clears WebGL's back buffer, even for an unchanged value.
    // Apply both dimensions once, directly before painting the replacement frame.
    if (this.resizePending && innerWidth && innerHeight) {
      const ratio =
        Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(6000000 / (innerWidth * innerHeight))) * this.detail
      const { width, height } = this.renderer.domElement
      // Switching between Retina and native layouts can preserve both buffer
      // dimensions. The scissor still needs Three's new CSS-to-pixel scale.
      if (
        this.renderer.getPixelRatio() !== ratio ||
        width !== Math.floor(innerWidth * ratio) ||
        height !== Math.floor(innerHeight * ratio)
      ) {
        this.landscape.reset()
        this.renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio)
      }
      this.resizePending = false
    }
    const c = this.camera
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    // Thin terrain tiles and bridges have loose bounding spheres. Test their
    // world-space boxes against the visible part of the lens instead.
    const margin = Math.max(0, letterbox - 6 / this.renderer.domElement.height)
    this.clip.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    if (margin) for (let i = 1; i < 16; i += 4) this.clip.elements[i] /= 1 - 2 * margin
    this.view.setFromProjectionMatrix(this.clip)
    for (const section of this.sections)
      section.visible = this.view.intersectsBox(section.geometry.boundingBox!)
    this.army.draw(forms, c, t, this.river.wakes, salute)
    this.air.draw(forms, t, c)
    this.river.draw(t, this.renderer, c)
    // Clear before scissoring. A partial clear can make a tile-based GPU
    // reload the previous multisampled colour and depth for the whole frame.
    this.renderer.clear(true, true, false)
    this.renderer.autoClear = false
    // Skip fragments hidden by the opaque cinema bars. Leave three physical
    // pixels under each bar for fractional CSS scaling and texture filtering.
    if (letterbox) {
      const border = Math.max(0, innerHeight * letterbox - 3 / this.renderer.getPixelRatio())
      this.renderer.setScissor(0, border, innerWidth, innerHeight - border * 2)
      this.renderer.setScissorTest(true)
    }
    this.cinematic.value = this.watching
    this.landscape.draw(this.renderer, c, letterbox === 0)
    this.renderer.render(this.scene, c)
    this.renderer.autoClear = true
    if (letterbox) this.renderer.setScissorTest(false)
    // Only the resolved colour is needed for presentation.
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH])
    const now = performance.now(),
      dt = now - this.last
    this.last = now
    if (dt < 130 && dt > 2) {
      this.average += 0.065 * (dt - this.average)
      if (++this.frames >= 80) {
        this.frames = 0
        // Require several stable samples before increasing fidelity. A borderline GPU can otherwise
        // oscillate between resolutions throughout a large engagement.
        this.increaseSamples = this.average < 18 ? this.increaseSamples + 1 : 0
        const change = this.average > 26 ? -0.12 : this.increaseSamples >= 3 ? 0.06 : 0
        const scale = clamp(this.detail + change, 0.64, 1)
        if (this.detail !== scale) {
          this.detail = scale
          this.resizePending = true
          this.increaseSamples = 0
        }
      }
    }
  }
  intro(t: number) {
    if (t === 0) this.army.reset()
    this.grade.set(1.15, 0.95)
    this.vignette.visible = false
    const { units, title } = film(t, this.camera)
    this.tactics.hide()
    this.tactics.volley(units, t)
    this.filmShade.visible = true
    this.render(units, t, undefined, 0.085)
    this.filmShade.visible = false
    return title
  }
  begin(b: Battle, id: number | null) {
    this.army.reset()
    this.tactics.reset()
    this.flight.reset()
    this.watching = false
    const seat = Math.max(
      0,
      b.players.findIndex((p) => p.id === id)
    )
    this.seat = seat
    this.armies = b.players.length
    this.target = overview(seat, this.armies, this.camera.aspect)
    this.current = { ...this.target }
  }
  opening(forms: Formation[], time: number) {
    this.grade.set(1, 1)
    this.tactics.hide()
    this.vignette.visible = false
    this.target = overview(this.seat, this.armies, this.camera.aspect)
    this.current = { ...this.target }
    const focus = flyover(time, this.camera, this.seat, this.armies)
    const t = reviewTime(time, this.armies)
    const shot = inspection(t)
    const kind = shot?.kind ?? (t >= ARRIVE && focus === this.seat ? 1 : undefined)
    const salute = kind === undefined ? undefined : focus * CORPS.length + kind
    if (shot?.kind === 3 && salute !== undefined) this.tactics.salute(salute, t - LOOSE)
    this.render(forms, time, salute, 0.087)
    return focus
  }
  startTracking(f: Formation, forms: Formation[]) {
    this.flight.begin(this.watching ? 'switch' : 'down', this.reduced.matches)
    this.watching = true
    this.follow.start(f, forms)
  }
  stopTracking(f: Formation) {
    if (!this.watching) return
    this.watching = false
    this.flight.begin('up', this.reduced.matches)
    // Restore the command view. If the riders have crossed the map while
    // followed, keep them on screen instead of returning to an empty field.
    if (this.current.d < 108 || distance(this.current, f) > this.current.d * 0.47) {
      this.focus(f, Math.max(this.current.d, 148))
      this.current = { ...this.target }
    }
  }
  orbitBy(dx: number, dy: number) {
    this.follow.orbit(dx, dy)
  }
  trackZoom(by: number) {
    this.follow.zoom(by)
  }
  track(f: Formation, forms: Formation[], t: number, dt: number) {
    this.grade.set(1.045, 0.93)
    this.vignette.visible = true
    this.flight.apply(this.camera, this.follow.view(f, forms, this.motion, t, dt), dt)
    this.tactics.hide()
    this.tactics.volley(forms, t)
    this.render(forms, t, undefined, 0.076)
  }
  get yaw() {
    return this.current.yaw
  }
  get wading() {
    return this.river.wakes.wading
  }
  get motion() {
    return this.army.motion
  }
  get zoom() {
    return this.current.d
  }
  focus(where: Point, d = this.target.d) {
    Object.assign(this.target, within(where.x, where.z, RADIUS + 18), { d: clamp(d, 5, RADIUS * 2.75) })
  }
  rotate(angle: number) {
    this.target.yaw += angle
  }
  dolly(n: number) {
    this.target.d = clamp(this.target.d * Math.exp(n), 5, RADIUS * 2.75)
  }
  pan(dx: number, dz: number) {
    const { x, z, yaw, d } = this.target,
      cs = Math.cos(yaw),
      sn = Math.sin(yaw)
    this.focus({ x: x + (dx * cs + dz * sn) * d, z: z + (dz * cs - dx * sn) * d })
  }
  screen(point: Point, lift = 0) {
    const v = this.v.set(point.x, ground(point.x, point.z) + lift, point.z).project(this.camera)
    return {
      x: (v.x + 1) * this.viewport.x * 0.5,
      y: (1 - v.y) * this.viewport.y * 0.5,
      visible: v.z < 1 && v.z > 0,
    }
  }
  pick(x: number, y: number) {
    this.ray.setFromCamera(this.ndc.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera)
    const { origin, direction } = this.ray.ray
    let lo = 0
    for (let hi = 2; hi < 1920; hi += 2 + hi * 0.04) {
      const px = origin.x + direction.x * hi,
        pz = origin.z + direction.z * hi
      if (origin.y + direction.y * hi <= surface(px, pz)) {
        for (let j = 0; j < 10; j++) {
          const t = (hi + lo) / 2
          if (origin.y + direction.y * t > surface(origin.x + direction.x * t, origin.z + direction.z * t))
            lo = t
          else hi = t
        }
        return { x: origin.x + direction.x * hi, z: origin.z + direction.z * hi }
      }
      lo = hi
    }
    return null
  }
  play(forms: Formation[], time: number, dt: number) {
    this.grade.set(1, 1)
    this.vignette.visible = true
    const k = 1 - Math.exp(-dt * 9),
      cam = this.camera
    const cur = this.current
    for (const key of ['x', 'z', 'yaw', 'd'] as const) {
      const delta = this.target[key] - cur[key]
      // Finish the exponential ease below a hundredth of a pixel.
      if (Math.abs(delta) < (key === 'yaw' ? 1e-7 : 0.000001)) cur[key] = this.target[key]
      else cur[key] += delta * k
    }
    const { x, z, d, yaw } = cur
    const pitch = pitchAt(d)
    const cx = x + Math.sin(yaw) * d * Math.cos(pitch),
      cz = z + Math.cos(yaw) * d * Math.cos(pitch)
    const y = ground(x, z) + 1.3
    let cy = y + Math.sin(pitch) * d
    // Lift the camera when a crest crosses the sightline to the cursor's focus.
    for (let j = 1; j <= 16; j++) {
      const u = j / 16
      const floor = ground(x + (cx - x) * u, z + (cz - z) * u) + 0.54 + u * 1.19
      cy = Math.max(cy, y + (floor - y) / u)
    }
    this.flight.apply(cam, { x, y, z, yaw, radius: d * Math.cos(pitch), height: cy - y, fov: 47 }, dt)
    this.render(forms, time)
  }
}
