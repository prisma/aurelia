import type { Connection } from './session'
import { el } from './menu'
import { HOUSES } from '../game/shared'
import { Pacing } from './pacing'

// The chart and rates reflect packets received by this browser. Frame byte counts
// exclude transport framing and are measured after WebSocket decompression.
export function networkPanel(net: Connection) {
  const box = el('traffic')
  const world = el('world') as HTMLCanvasElement
  const pacing = new Pacing()
  document.addEventListener('visibilitychange', () => pacing.reset())
  const canvas = box.querySelector('canvas')!
  const ctx = canvas.getContext('2d')!
  const show = () => {
    box.hidden = !box.hidden
    if (!box.hidden) draw()
  }
  const draw = () => {
    if (box.hidden) return
    const end = performance.now()
    const history = net.traffic.filter((s) => end - s.time < 12000)
    const recent = history.filter((s) => end - s.time < 2000)
    const bytes = recent.reduce((n, p) => n + p.bytes, 0)
    const reports = recent.filter((p) => p.state).length
    el('ws-status').textContent = net.online ? (net.id === null ? 'Spectator' : HOUSES[net.id].name) : 'Offline'
    el('ws-rate').textContent = reports / 2 + ' / s'
    el('ws-ping').textContent = net.online && net.ping ? net.ping + ' ms' : '—'
    el('ws-bytes').textContent = (bytes / 2000).toFixed(1) + ' kB/s'
    if (document.body.dataset.view === 'battle') {
      const sample = pacing.recent()
      el('frame-rate').textContent = sample ? sample.fps.toFixed(1) + ' fps' : '—'
      el('frame-time').textContent = sample ? sample.p95.toFixed(1) + ' ms' : '—'
      el('frame-size').textContent = world.width + ' × ' + world.height
    }
    const peaks = Array<number>(48).fill(0)
    for (const r of history) peaks[Math.max(0, 47 - Math.floor((end - r.time) / 250))] += r.bytes
    const high = Math.max(...peaks, 1000)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height)
    grad.addColorStop(0, '#ffdc99')
    grad.addColorStop(1, '#b76829')
    ctx.fillStyle = grad
    for (const [i, v] of peaks.entries()) {
      const h = v ? Math.max(4, Math.round(((canvas.height - 2) * v) / high)) : 1
      ctx.fillRect(i * 16, canvas.height - h, 12, h)
    }
  }
  el('connection').onclick = show
  el('traffic-close').onclick = show
  window.addEventListener('keydown', (e) => {
    if (
      e.code === 'KeyN' &&
      !e.repeat &&
      !e.altKey &&
      !e.metaKey &&
      !e.ctrlKey &&
      !document.body.classList.contains('directory') &&
      !document.body.classList.contains('opening') &&
      !(el('dialog') as HTMLDialogElement).open
    )
      show()
  })
  setInterval(draw, 250)
  return pacing
}
