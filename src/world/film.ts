import type { PerspectiveCamera } from 'three'
import { clamp, type Formation } from '../game/shared'
import { ground, smooth } from './common'

export const FILM = 15
// The title's gradients render with the world, below the full-resolution lettering.
export const titleShade = `
varying vec2 p;
uniform vec2 viewport;
void main() {
  // Radial and lower-edge gradients in premultiplied display colours.
  float r=1.414214*length(p-.5);
  const vec4 middle=vec4(24.,13.,5.,255.)*(33./65025.);
  const vec4 edge=vec4(9.,8.,5.,255.)*(171./65025.);
  vec4 tint = r < .6 ? middle*max(0.,(r-.24)/.36) : mix(middle,edge,min(1.,(r-.6)/.32));
  vec4 dusk=vec4(7.,8.,9.,255.)*(156./65025.)*max(0.,1.-p.y/.42);
  tint+=dusk*(1.-tint.a);
  // The original inset shadow has a spread of 1.1vw and a 9vw blur.
  vec2 d=min(p,1.-p)*viewport/viewport.x;
  vec2 clear=smoothstep(vec2(-.076),vec2(.098),d);
  vec4 rim=vec4(27.,14.,4.,255.)*(56./65025.)*(1.-clear.x*clear.y);
  gl_FragColor=rim+tint*(1.-rim.a);
}
`

// A camera reel over the same terrain, army models, cloth and animation paths as the playable map.
// This is blocking for the opening sequence only. No interactive state is simulated in the browser.
export function film(t: number, camera: PerspectiveCamera) {
  const units: Formation[] = []
  const cohort = (x: number, z: number, kind: number, owner = 0, angle = Math.PI, combat = false) => {
    units.push({
      id: units.length,
      x,
      z,
      angle,
      kind,
      owner,
      hp: 100,
      moving: true,
      brace: false,
      goal: null,
      charge: 0,
      strikeAt: -10,
      victim: null,
      target: null,
      seeking: false,
      fighting: combat ? 1 : null,
    })
  }
  const look = (x: number, y: number, z: number, tx: number, ty: number, tz: number, fov: number) => {
    camera.position.set(x, y, z)
    camera.lookAt(tx, ty, tz)
    camera.fov = fov
  }
  let title = 0
  if (t < 5.3) {
    const w = t / 5.3
    for (let i = -2; i <= 2; i++)
      for (let j = 0; j < 4; j++)
        cohort(i * 24, 106 - j * 19 - t * 2.1, Math.abs(i) === 2 ? 2 : (j + i + 6) % 3)
    for (let i = -4; i < 5; i++) cohort(i * 25, -39 + t * 1.7, Math.abs(i) % 3, 1, 0)
    const x = 6 - 15 * w,
      z = 117 - 26 * w,
      y = ground(x, z) + 4.7 + 14 * w * w
    look(x, y, z, x + 13, y + 1 - 12 * w * w, z - 58, 48)
  } else if (t < 9.8) {
    const k = t - 5.3
    for (let i = -2; i <= 2; i++)
      for (let j = 0; j < 3; j++)
        cohort(i * 23, -42 - j * 17 + k * 1.86, j === 0 ? (i === 0 ? 1 : 0) : j % 3, 0, 0)
    // Match the march and arc around one guard. A parallel track at this
    // distance would sweep the whole cohort across the lens in four seconds.
    const w = k / 4.5,
      turn = 0.42 * w + 0.58 * smooth(w)
    const tx = -3.1,
      tz = -42 + k * 1.86 + 4.62
    const angle = -0.814 + 0.97 * turn
    const radius = 8.92 - 4.29 * Math.sin(Math.PI * w) ** 2
    const x = tx + Math.sin(angle) * radius,
      z = tz + Math.cos(angle) * radius
    look(x, ground(x, z) + 1.09 + 1.94 * turn, z, tx, ground(tx, tz) + 1.47, tz, 45)
  } else {
    const k = t - 9.8,
      w = k / 5.2
    for (let i = -4; i <= 4; i++)
      for (let j = 0; j < 2; j++) {
        const z = 18 + j * 21 - k * 2.13 + Math.abs(i) * 1.3
        const index = units.length
        cohort(i * 23, z, Math.abs(i + j) % 3, 0, Math.PI, z < 11)
        cohort(i * 23, -z, Math.abs(i + j + 1) % 3, 1, 0, z < 11)
        if (z < 11) {
          units[index].fighting = index + 1
          units[index + 1].fighting = index
        }
      }
    for (let i = 0; i < 4; i++) {
      cohort(-91 + i * 22, 58 - k * 3, 4)
      cohort(31 + i * 22, -64 + k * 3, 4, 1, 0)
    }
    for (const [x, z, k, target] of [
      [-34, 35, 0, 13],
      [34, -35, 1, 24],
    ]) {
      cohort(x, z, 3, k, k ? 0 : Math.PI)
      units[units.length - 1].fighting = target
    }
    look(-68 - 36 * w, 22 + 32 * w, 71 + 43 * w, 9, 10 + 3 * w, -48, 49)
    title = smooth(clamp((k - 1.5) / 1.25, 0, 1))
  }
  return { units, title }
}
