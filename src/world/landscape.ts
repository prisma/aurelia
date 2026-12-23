import * as T from 'three'

// Only ground and sky have constant colour at a fixed viewpoint. Keep their
// shaded pixels in one GPU texture. Rasterise the same terrain into the real
// multisampled depth buffer on every frame, including along the riverbanks.
// No depth readback, depth resolve or second multisample framebuffer is needed.
export class Landscape {
  readonly scene = new T.Scene()
  private depth = new T.ShaderMaterial({
    colorWrite: false,
    vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'void main(){gl_FragColor=vec4(0.);}',
  })
  private image = { value: null as T.FramebufferTexture | null }
  private backdrop = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      allowOverride: false,
      depthTest: false,
      depthWrite: false,
      uniforms: { pixels: this.image },
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
        uniform sampler2D pixels;
        void main(){gl_FragColor=texelFetch(pixels,ivec2(gl_FragCoord.xy),0);}
      `,
    })
  )
  private view = new T.Matrix4()
  private projection = new T.Matrix4()
  private held = 0
  constructor(private sky: T.Mesh) {
    this.backdrop.frustumCulled = false
    this.backdrop.renderOrder = -1
    this.scene.add(sky, this.backdrop)
  }
  drawCached(renderer: T.WebGLRenderer, camera: T.Camera) {
    this.sky.visible = false
    this.backdrop.visible = true
    this.scene.overrideMaterial = this.depth
    renderer.render(this.scene, camera)
  }
  reset() {
    this.held = 0
    this.image.value?.dispose()
    this.image.value = null
  }
  draw(renderer: T.WebGLRenderer, camera: T.Camera, allowReuse: boolean) {
    if (
      allowReuse &&
      this.projection.equals(camera.projectionMatrix) &&
      this.view.equals(camera.matrixWorldInverse)
    ) {
      this.held++
    } else {
      this.held = 0
      this.projection.copy(camera.projectionMatrix)
      this.view.copy(camera.matrixWorldInverse)
    }
    // Wait for a settled camera. Moving, orbiting and tracking never copy
    // the framebuffer. Resume regular shading on the first frame of a move.
    // Keep the first GPU allocation clear of the command HUD's first paint.
    // Subsequent views reuse the same allocation after two steady frames.
    const captureAt = this.image.value ? 2 : 8
    if (this.held > captureAt) return this.drawCached(renderer, camera)
    this.sky.visible = true
    this.backdrop.visible = false
    this.scene.overrideMaterial = null
    renderer.render(this.scene, camera)
    if (this.held === captureAt) {
      const { width, height } = renderer.domElement
      if (!this.image.value) {
        // copyTexSubImage2D requires a matching RGB destination when the
        // browser's drawing buffer has no alpha channel.
        const texture = new T.FramebufferTexture(width, height)
        texture.format = T.RGBFormat
        texture.internalFormat = 'RGB8'
        this.image.value = texture
      }
      renderer.copyFramebufferToTexture(this.image.value)
    }
  }
}
