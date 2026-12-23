import { CAPACITY, HOUSES, RALLY_DURATION, RALLY_BONUS, timeString } from '../game/shared'
import type { Snapshot } from '../game/shared'
import { icon, slot } from './art'
import type { Connection } from './session'
import type { Effect, Soundscape } from './audio'
export const el = (id: string) => document.getElementById(id)!
export function decorate() {
  document
    .querySelectorAll<HTMLElement>('[data-icon]')
    .forEach((node) => (node.innerHTML = icon(node.dataset.icon!)))
}
export function renderLobby(state: Snapshot, net: Connection) {
  const count = state.players.length
  el('slots').innerHTML = Array.from({ length: CAPACITY }, (_, i) => {
    const p = state.players[i]
    return slot(p?.id ?? -1, !!p?.bot, p?.id === net.id, p ? HOUSES[p.id].cloth : '')
  }).join('')
  const starting = state.countdown !== null
  const full = net.id === null
  el('waiting').innerHTML = full
    ? 'Lobby full · Waiting for a seat'
    : `<b>${count}</b> of <b>${CAPACITY}</b> players waiting` +
      (starting ? ` &nbsp;·&nbsp; Starts in <time>${timeString(state.countdown!)}</time>` : '')
  const btn = el('ready') as HTMLButtonElement
  btn.disabled = !net.online || full
  btn.innerHTML = full
    ? 'Waiting for a seat'
    : starting
      ? icon('swords') + 'Start now'
      : icon('plus') + 'Add computer player'
}
export function showDialog(battle: boolean, canResign: boolean, net: Connection, music: Soundscape) {
  const modal = el('dialog') as HTMLDialogElement
  if (battle && net.id === null) {
    modal.innerHTML = `<button class="close" aria-label="Close">${icon('cross')}</button>
      <h2>Watching the battle</h2>
      <p>Follow either army without taking a seat. You can look around freely while the commanders fight.</p>
      <dl>
        <dt>Follow a cohort</dt><dd>Click its banner</dd>
        <dt>Orbit and zoom</dt><dd>Drag · Scroll</dd>
        <dt>Return to overview</dt><dd>F</dd>
        <dt>Pan and rotate</dt><dd>W A S D · Q E</dd>
        <dt>Tactical map</dt><dd>M · Click to look</dd>
        <dt>Network and frame rate</dt><dd>N</dd>
      </dl>
      <button class="primary" id="resume">Back to battle</button>
      <div><a href="/regions" class="secondary">Choose a region</a></div>`
    modal.querySelector('.close')!.addEventListener('click', () => modal.close())
    el('resume').onclick = () => modal.close()
    modal.showModal()
    return
  }
  modal.innerHTML = `<button class="close" aria-label="Close">${icon('cross')}</button>
  <h2>How to play</h2>
  <p>Take command after the flyover, which lasts 20–26 seconds depending on army count. Be the last army standing. If several armies survive the hour, the battle ends in a draw.</p>
  <dl>
    <dt>Engage enemies</dt><dd>G · Selection or whole army</dd>
    <dt>Select cohorts</dt><dd>Click · Drag · 1–5</dd>
    <dt>Add to selection</dt><dd>Shift + click</dd>
    <dt>Move or attack</dt><dd>Click ground or enemy</dd>
    <dt>Pan the camera</dt><dd>W A S D · Right drag</dd>
    <dt>Rotate and zoom</dt><dd>Q E · Scroll</dd>
    <dt>Focus selection</dt><dd>Space · Double-click card</dd>
    <dt>Select all · Stop · Brace</dt><dd>Shift A · Shift S · B</dd>
    <dt>Follow selection</dt><dd>F to follow or return · 1–5 to switch</dd>
    <dt>Tactical map</dt><dd>M · Right-click to march</dd>
    <dt>Rally · Network</dt><dd>R · N</dd>
  </dl>
  <p>Keep Praetorians or Legionaries between your archers and the enemy. Watch the archer card for <b>Screened</b> or <b>Exposed</b>. Use bridges or fords to cross the river at full speed. Flank spears with cavalry. Outnumbered survivors may flee, then stop. Give them a new order to advance. Brace reduces damage. Rally grants +${RALLY_BONUS * 100}% damage for ${RALLY_DURATION} seconds.</p>
  <section id="hear" aria-label="Preview battle sounds"></section>
  <button class="primary" id="resume">${battle ? 'Return to battle' : 'Back to lobby'}</button>
  ${canResign ? '<div><button class="secondary" id="resign">Concede battle</button></div>' : ''}`
  modal.querySelector('.close')!.addEventListener('click', () => modal.close())
  const samples = el('hear')
  const preview = () => {
    samples.replaceChildren()
    if (!music.enabled) {
      const button = document.createElement('button')
      button.innerHTML = icon('muted') + 'Enable sound to hear the battle cues'
      button.onclick = () => {
        el('sound').click()
        if (music.enabled) preview()
      }
      samples.appendChild(button)
      return
    }
    const cues: [Effect, string][] = [
      ['blade', 'Your melee attack'],
      ['bow', 'Your arrows'],
      ['shield', 'Taking a hit'],
    ]
    for (const [key, label] of cues) {
      const button = document.createElement('button')
      button.dataset.sound = key
      button.title = 'Play sound · ' + label
      button.setAttribute('aria-label', button.title)
      button.innerHTML = icon('sound') + label
      button.onclick = () => {
        music.preview(key)
        button.animate([{ filter: 'brightness(1.8)' }, { filter: 'brightness(1)' }], 580)
      }
      samples.appendChild(button)
    }
  }
  if (globalThis.AudioContext) preview()
  el('resume').onclick = () => modal.close()
  if (canResign)
    el('resign').onclick = () => {
      el('resign').innerText = 'Confirm surrender'
      el('resign').onclick = () => {
        net.send({ type: 'resign' })
        modal.close()
      }
    }
  modal.showModal()
}
export function embers(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  // Cache the glow once. A blur per particle can keep the GPU busy even with another tab in battle.
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 48
  const stamp = sprite.getContext('2d')!
  stamp.fillStyle = '#ff7e29'
  stamp.shadowColor = '#fb4c0a'
  stamp.shadowBlur = 8
  stamp.ellipse(24, 24, 2, 6, 0.33, 0, 2 * Math.PI)
  stamp.fill()
  const motes = Array.from({ length: 114 }, () => ({
    x: Math.random(),
    y: Math.random(),
    s: 0.35 + Math.random(),
    phase: Math.random() * 44,
  }))
  let last = 0
  return (time: number) => {
    if (document.hidden || time - last < 0.033) return
    last = time
    const w = Math.min(innerWidth * devicePixelRatio, 3000),
      h = (w * innerHeight) / innerWidth
    if (canvas.width !== Math.floor(w) || canvas.height !== Math.floor(h)) {
      canvas.width = w
      canvas.height = h
    }
    ctx.clearRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'lighter'
    for (const p of motes) {
      const k = (p.y + time * p.s * 0.045) % 1
      const x = w * ((p.x + time * 0.012 + 0.019 * Math.sin(time * 0.76 + p.phase)) % 1)
      const y = h * (1.03 - k * 0.83)
      ctx.globalAlpha = Math.max(0, (1 - k * k) * (0.36 + 0.34 * Math.sin(p.phase + time * 2)))
      const size = w * 0.01368 * p.s
      ctx.drawImage(sprite, x - size * 0.5, y - size * 0.5, size, size)
    }
  }
}
