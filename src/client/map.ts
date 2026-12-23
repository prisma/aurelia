import { Vector3 } from 'three'
import { canvas, ground, random } from '../world/common'
import { farm, lineOfRiver, roads } from '../world/countryside'
import { channel, breadth, crossings, fords } from '../game/river'
import type { Field } from '../world/scene'
import { HOUSES, RADIUS, clamp, type Formation, type Point } from '../game/shared'

const size = 520
const half = size / 2
const unit = half / RADIUS
const bearings = [
  [-1, 1],
  [1, 1],
  [1, -1],
  [-1, -1],
]
const names: [string, number, number][] = [
  ['Aqueduct', 0, -381],
  ['Citadel', -202, -286],
  ['The Falls', -339, -89],
  ['Amphitheatre', 304, -71],
  ['West Bridge', -154, -132],
  ['East Bridge', 76, -5],
  ['Shallows', -16, 90],
  ['Harbour', 292, 153],
  ['South Camp', -187, 297],
]

// A north-up shaded relief print. The chart and the field use the same road
// curves, shorelines, crop outlines and heights. Bake the paper only once.
function printChart(detail: boolean) {
  const scale = detail ? 2 : 1
  const width = size * scale
  const c = canvas(width)
  const rng = random(53)
  const pixels = c.createImageData(width, width)
  for (let j = 0; j < width; j++)
    for (let i = 0; i < width; i++) {
      const x = (i / scale - half) / unit,
        z = (j / scale - half) / unit
      const h = ground(x, z),
        shade = h - ground(x + 3, z - 3)
      const relief = clamp(shade * 0.38, -0.57, 0.48) + rng() * 0.2 + 0.9
      const s = relief * (Math.abs(h % 1.5) < 0.115 ? 0.84 : 1)
      const k = (j * width + i) * 4
      pixels.data[k] = (detail ? 194 : 136) * s
      pixels.data[k + 1] = (detail ? 158 : 113) * s
      pixels.data[k + 2] = (detail ? 100 : 71) * s
      pixels.data[k + 3] = 255
    }
  c.putImageData(pixels, 0, 0)
  c.scale(scale, scale)
  c.save()
  c.translate(half, half)
  c.scale(unit, unit)
  c.globalAlpha = 0.29
  farm(c, true)
  c.globalAlpha = 1
  roads(c, true)
  lineOfRiver(c)
  c.lineWidth = 3
  c.strokeStyle = '#3624158a'
  c.fillStyle = '#407583'
  c.fill()
  c.stroke()
  lineOfRiver(c, -4)
  c.lineWidth = 1.7
  c.strokeStyle = '#9fcfd099'
  c.stroke()
  for (const x of crossings) {
    const z = channel(x),
      width = breadth(x) + 6
    c.fillStyle = '#edca8c'
    c.fillRect(x - 9, z - width, 18, width * 2)
    c.lineWidth = 2.2
    c.strokeStyle = '#40301b'
    c.strokeRect(x - 9, z - width, 18, width * 2)
  }
  if (detail) {
    c.fillStyle = '#fce2a0a3'
    for (const x of fords) {
      for (let z = channel(x) - breadth(x); z < channel(x) + breadth(x); z += 6) c.fillRect(x - 6, z, 12, 3)
    }
    c.font = '700 18px Cinzel,serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#271506'
    c.strokeStyle = '#f2d6a09e'
    c.lineWidth = 3.6
    for (const [text, x, z] of names) {
      c.strokeText(text, x, z)
      c.fillText(text, x, z)
    }
  }
  c.restore()
  c.strokeStyle = 'rgba(58,38,16,.23)'
  c.lineWidth = detail ? 0.8 : 2
  for (let i = 0; i < size; i += size / 10) {
    c.beginPath()
    c.moveTo(i, 0)
    c.lineTo(i, size)
    c.moveTo(0, i)
    c.lineTo(size, i)
    c.stroke()
  }
  const vignette = c.createRadialGradient(half, half, 80, half, half, half + 6)
  vignette.addColorStop(0, '#26160513')
  vignette.addColorStop(0.82, '#140c0431')
  vignette.addColorStop(1, '#140c049c')
  c.fillStyle = vignette
  c.fillRect(0, 0, size, size)
  if (detail) {
    c.strokeStyle = '#513117aa'
    c.lineWidth = 1.3
    for (let d = 0; d < 360; d += 2) {
      const a = (d * Math.PI) / 180,
        s = Math.sin(a),
        co = Math.cos(a)
      const r = half - (d % 10 === 0 ? 12 : 6)
      c.beginPath()
      c.moveTo(half + s * r, half - co * r)
      c.lineTo(half + s * half, half - co * half)
      c.stroke()
    }
  }
  return c.canvas
}

export class Minimap {
  // Both papers are static. Print them during scene setup so pressing M
  // never computes a million terrain samples on a live battle frame.
  private readonly terrain = printChart(false)
  private readonly chart = printChart(true)
  private ctx: CanvasRenderingContext2D
  private ray = new Vector3()
  private button = document.getElementById('expand-map')!
  expanded = false
  constructor(readonly board: HTMLCanvasElement) {
    this.ctx = board.getContext('2d')!
    this.button.onclick = () => this.expand(!this.expanded)
  }
  expand(on: boolean) {
    if (on === this.expanded) return
    this.expanded = on
    this.button.setAttribute('aria-expanded', String(on))
    this.button.title = on ? 'Close map · M or Esc' : 'Expand tactical map · M'
    this.button.setAttribute('aria-label', this.button.title)
    this.board.parentElement!.classList.toggle('expanded', on)
    const w = size * (on ? 2 : 1)
    this.board.width = this.board.height = w
    this.ctx.drawImage(on ? this.chart : this.terrain, 0, 0)
  }
  where(e: MouseEvent): Point {
    const r = this.board.getBoundingClientRect()
    const x = this.board.clientLeft,
      z = this.board.clientTop
    return {
      x: ((e.clientX - r.left - x) / (r.width - 2 * x) - 0.5) * RADIUS * 2,
      z: ((e.clientY - r.top - z) / (r.height - 2 * z) - 0.5) * RADIUS * 2,
    }
  }
  draw(field: Field, formations: Formation[], selected: Set<number>) {
    const c = this.ctx
    c.drawImage(this.expanded ? this.chart : this.terrain, 0, 0)
    c.save()
    const s = this.board.width / size
    c.translate(half * s, half * s)
    c.scale(unit * s, unit * s)
    c.beginPath()
    const eye = field.camera.position
    // Intersect the camera's corner rays with the focus plane. Allow the
    // upper rays to run off the paper when looking out over the horizon.
    const center = field.pick(innerWidth * 0.5, innerHeight * 0.5)
    if (center) {
      const height = Math.max(1, eye.y - ground(center.x, center.z))
      for (const [x, y] of bearings) {
        const r = this.ray.set(x, y, 0.5).unproject(field.camera).sub(eye).normalize()
        const k = height / Math.max(0.0001, -r.y)
        c.lineTo(eye.x + r.x * k, eye.z + r.z * k)
      }
      c.closePath()
      c.fillStyle = this.expanded ? '#fffddb1f' : '#fffdd328'
      c.strokeStyle = '#fff4cbcf'
      c.lineWidth = this.expanded ? 1.8 : 3.6
      c.fill()
      c.stroke()
    }
    c.beginPath()
    c.arc(eye.x, eye.z, 3 / unit, 0, Math.PI * 2)
    c.fillStyle = '#fff9da'
    c.fill()
    if (this.expanded) {
      c.save()
      c.lineWidth = 2.6
      c.setLineDash([7, 5])
      for (const f of formations) {
        if (!f.hp || !selected.has(f.id)) continue
        const goal = f.fallBack ?? f.via ?? (f.target !== null ? formations[f.target] : f.goal)
        if (!goal) continue
        c.strokeStyle = f.target !== null ? '#82280f' : '#fff3cd'
        c.beginPath()
        c.moveTo(f.x, f.z)
        if (goal === f.goal && f.crossing) for (const step of f.crossing) c.lineTo(step.x, step.z)
        c.lineTo(goal.x, goal.z)
        c.stroke()
        c.beginPath()
        c.arc(goal.x, goal.z, 6, 0, Math.PI * 2)
        c.stroke()
      }
      c.restore()
    }
    // Draw the live footprint of the ranks, including a scattered flank or a retreating column.
    for (const f of formations) {
      if (!f.hp) continue
      c.beginPath()
      for (const man of field.motion.units[f.id] ?? []) {
        if (man.visible && !man.fall) c.rect(man.x - 2, man.z - 2, 4, 4)
      }
      c.fillStyle = HOUSES[f.owner].color
      c.fill()
    }
    for (const f of formations) {
      if (!f.hp) continue
      c.beginPath()
      c.arc(f.x, f.z, this.expanded ? 8 : 5.7 / unit, 0, Math.PI * 2)
      c.fillStyle = HOUSES[f.owner].color
      c.strokeStyle = selected.has(f.id) ? '#fffadb' : '#201204'
      c.lineWidth = (selected.has(f.id) ? 3.4 : 2) / (this.expanded ? 1 : unit)
      c.stroke()
      c.fill()
    }
    c.restore()
  }
}
