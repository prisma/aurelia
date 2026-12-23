import * as T from 'three'

// A moving boot or hoof displaces the surface in its direction of travel.
// Each instance has one wake on the water and a small fan of airborne drops.
// The draw uses the soldier's actual gait phase, even during the title march.
const capacity = 1152
const droplets = 38

function geometry() {
  const g = new T.InstancedBufferGeometry()
  const vertices: number[] = []
  const indices: number[] = []
  for (let i = 0; i <= droplets; i++) {
    const j = i * 4
    vertices.push(-1, -1, i, 1, -1, i, 1, 1, i, -1, 1, i)
    indices.push(j, j + 1, j + 2, j, j + 2, j + 3)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setIndex(indices)
  return g
}

const vertexShader = `
attribute vec4 spot;
attribute vec4 stepData;
varying vec2 p;
varying vec3 stride;
varying float air, shine;
void main(){
  p=position.xy;
  float horse=stepData.x;
  float pace=stepData.y;
  float power=stepData.z;
  float seed=stepData.w;
  vec2 front=vec2(sin(spot.w),cos(spot.w));
  vec2 right=vec2(front.y,-front.x);
  float d=distance(spot.xyz,cameraPosition);
  float phase=pace*(8.01+horse*2.12)+seed*1.41;
  float beat=phase/6.2831853;
  float width=.49+.33*horse;
  float lengthwise=.74+horse*1.58;
  stride=vec3(beat,horse,power*(1.-smoothstep(65.,148.,d)));
  air=step(.5,position.z);
  shine=1.;
  if(air<.5){
    vec2 motion=right*p.x*width+front*(p.y-.29)*lengthwise;
    vec3 wp=spot.xyz+vec3(motion.x,-.006*motion.x,motion.y);
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
  }else{
    if(d>62.){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    float id=position.z;
    float side=mod(id,2.)*2.-1.;
    float hoof=horse*(mod(floor(id*.5),2.)*2.-1.);
    vec3 scatter=fract(vec3(.7171,.2259,.3941)*id+vec3(7.3,2.53,6.28)*seed);
    float age=fract(beat+.5*step(0.,side*(hoof+.1))-.32*scatter.y-.21);
    float flight=age*(1.-age)*smoothstep(0.,.08,age);
    float burst=(.31+.49*scatter.y+horse*.19)*power;
    float h=flight*3.11*burst;
    float trail=hoof*.53+.24*scatter.x-age*(.86+horse*1.79)*power;
    vec2 drift=right*side*(.12+horse*.094+age*(.29+.41*scatter.x))+front*trail;
    vec3 wp=spot.xyz+vec3(drift.x,h-.006*drift.x,drift.y);
    vec4 center=viewMatrix*vec4(wp,1.);
    float radius=(.012+.036*scatter.z)*(1.-.54*age)*(.68+.44*horse);
    center.xy+=p*radius*vec2(1.,1.32);
    shine=(1.-smoothstep(28.,62.,d))*power*smoothstep(0.,.11,age)*(1.-age*age);
    gl_Position=projectionMatrix*center;
  }
}`
const fragmentShader = `
varying vec2 p;
varying vec3 stride;
varying float air, shine;
void main(){
  if(air>.5){
    gl_FragColor=vec4(1.,.976,.887,shine*(1.-smoothstep(.08,1.,dot(p,p))));
    return;
  }
  float phase=stride.x;
  float age=fract(phase*2.);
  float wiggle=sin(p.y*29.+phase*12.56637)*cos(p.x*17.+phase*6.28318);
  float edge=abs(p.x)-(.39-.31*p.y+.058*wiggle);
  float wake=(1.-smoothstep(.028,.235,abs(edge)))*(1.-smoothstep(.05,.84,p.y))*(1.+p.y);
  vec2 uv=vec2(p.x,p.y*(1.14+.58*stride.y)+age*.42);
  float r=length(uv)+wiggle*.033;
  float ring=(1.-smoothstep(.05,.18,abs(r-(.27+age*.62))))*(1.-age)*smoothstep(0.,.08,age);
  float foam=(.3+.21*wiggle)*(1.-smoothstep(.11,.75,length(vec2(p.x,p.y*1.7+.18))));
  float alpha=(.64*ring+.58*wake+foam)*stride.z;
  gl_FragColor=vec4(.84,.954,.931,alpha);
}`

export class Wakes extends T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial> {
  readonly wading = new Uint16Array(64)
  private spots = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  private steps = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  constructor() {
    super(
      geometry(),
      new T.ShaderMaterial({
        vertexShader,
        fragmentShader,
        depthWrite: false,
        transparent: true,
        side: T.DoubleSide,
        forceSinglePass: true,
      })
    )
    this.geometry.setAttribute('spot', this.spots)
    this.geometry.setAttribute('stepData', this.steps)
    this.frustumCulled = false
    this.renderOrder = 2
    this.reset()
  }
  reset() {
    this.geometry.instanceCount = 0
    this.wading.fill(0)
  }
  addStep(
    x: number,
    y: number,
    z: number,
    angle: number,
    horse: number,
    pace: number,
    walk: number,
    seed: number
  ) {
    if (this.geometry.instanceCount >= capacity) return
    const i = this.geometry.instanceCount++
    this.spots.setXYZW(i, x, y + 0.038, z, angle)
    this.steps.setXYZW(i, horse, pace, walk, seed)
  }
  flush() {
    this.visible = this.geometry.instanceCount > 0
    if (this.visible) this.spots.needsUpdate = this.steps.needsUpdate = true
  }
}
