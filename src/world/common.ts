import * as T from 'three'
import { RADIUS } from '../game/shared'

export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export { ground, hill, smooth } from './relief'
export const haze = `
vec3 haze(vec3 rgb,vec3 pos){
  vec3 ray=pos-cameraPosition;
  float d=length(ray);
  float altitude=smoothstep(32.,365.,cameraPosition.y);
  d=d*(1.-.29*smoothstep(40.,760.,d)) / (1.+altitude*max(.27,cameraPosition.y*.00192));
  float sun=pow(max(0.,dot(normalize(ray),normalize(vec3(.42,.25,-1.)))),6.);
  float f=1.-exp(-.0000041*d*d-.00023*d);
  vec3 mist=mix(vec3(.615,.655,.722),vec3(.937,.722,.493),sun);
  return mix(rgb,mist,f*.87)+sun*vec3(.099,.054,.018)*(1.-exp(-.012*d));
}`
export function canvas(size = 1024, h = size) {
  const el = document.createElement('canvas')
  el.width = size
  el.height = h
  return el.getContext('2d')!
}
export function mapped(c: CanvasRenderingContext2D) {
  const tex = new T.CanvasTexture(c.canvas)
  tex.anisotropy = 4
  return tex
}
export type Assets = Record<'sky' | 'soil' | 'trees' | 'armament' | 'materials', T.Texture>
export async function assets(): Promise<Assets> {
  const loader = new T.TextureLoader()
  const [sky, soil, trees, armament, materials] = await Promise.all(
    ['apennines', 'meadow', 'grove', 'armament', 'materials'].map((file) =>
      loader.loadAsync('/art/' + file + '.webp')
    )
  )
  soil.wrapS = soil.wrapT = T.MirroredRepeatWrapping
  soil.anisotropy = 8
  armament.anisotropy = materials.anisotropy = 4
  return { sky, soil, trees, armament, materials }
}
export function instance(geometry: T.BufferGeometry, name: string, values: number[], width: number) {
  geometry.setAttribute(name, new T.InstancedBufferAttribute(Float32Array.from(values), width))
}

// Clip nearby scenery on the camera side of the boundary when it stands between the
// camera and the field. Keep the distant skyline and top-down map intact.
export const foreground = `
  float rim=length(cameraPosition.xz);
  float cut=max(0.,rim-${RADIUS - 42}.)*(1.-smoothstep(231.,483.,cameraPosition.y));
  if(length(wp.xz)>${RADIUS - 9}. && distance(wp.xz,cameraPosition.xz)<cut)discard;
  if(distance(wp,cameraPosition)<4.)discard;
`
