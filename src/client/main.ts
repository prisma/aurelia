import { networkPanel } from './traffic'
import { BattleUI } from './battle'
import { Field } from '../world/scene'
import { FILM } from '../world/film'
import { Connection } from './session'
import { Soundscape } from './audio'
import { el, decorate, embers, renderLobby, showDialog } from './menu'
import { icon } from './art'
import type { Snapshot } from '../game/shared'
import { regionName, type Region } from '../game/regions'
import { regionList } from './regions'

decorate()
const region = document.body.dataset.region as Region | 'local'
const path = location.pathname
const landing = path === '/' || path === '/index.html'
const mode =
  path === '/watch' ? 'watch' : path === '/regions' || (landing && region !== 'local') ? 'browse' : 'play'
const refreshRegions = mode === 'browse' ? regionList() : undefined
el('spectator-region').textContent = regionName(region)
if (region !== 'local' && mode === 'play') {
  el('change-region').hidden = false
  el('change-region').querySelector('span:last-child')!.textContent = regionName(region)
}
const music = new Soundscape()
const motes = embers(el('embers') as HTMLCanvasElement)
const dialog = el('dialog') as HTMLDialogElement
const view = () => document.body.dataset.view
let state: Snapshot | undefined
let field: Field
let battle: BattleUI
let introAt = 0,
  last = 0
el('caption').innerHTML = document.querySelector('.insignia')!.outerHTML.replaceAll('metal', 'cinemaMetal')
function startIntro() {
  dialog.close()
  document.body.dataset.view = 'intro'
  field.intro(0)
  introAt = performance.now()
  el('caption').style.opacity = '0'
}
el('replay').onclick = () => (field ? startIntro() : loadField(true))
const net = new Connection(
  receive,
  () => {
    el('connection').classList.toggle('online', net.online)
    el('connection-text').innerText = net.online ? 'Connected' : 'Connecting'
    el('latency').textContent = net.online && net.ping ? net.ping + ' ms' : ''
    el('offline').hidden = net.online || view() !== 'battle'
    if (!net.online) (el('ready') as HTMLButtonElement).disabled = true
  },
  mode
)
const pacing = networkPanel(net)
function receive(next: Snapshot) {
  const fresh = state?.battle?.serial !== next.battle?.serial || view() !== 'battle'
  state = next
  if (net.spectator && next.stage === 'lobby') {
    // A game can finish between a directory refresh and the click on Watch.
    location.replace('/regions')
    return
  }
  if (view() === 'intro' || view() === 'loading') return
  if (next.stage === 'lobby') {
    document.body.classList.remove('opening')
    document.body.classList.remove('spectating')
    el('opening').hidden = true
    music.sync('lobby')
    document.body.dataset.view = 'lobby'
    renderLobby(next, net)
  } else {
    if (fresh) {
      pacing.reset()
      dialog.close()
      if (!next.battle?.opening && next.stage === 'battle') music.cue('start')
    }
    battle.state(next.battle!, fresh)
    document.body.dataset.view = 'battle'
  }
}
function finishIntro() {
  document.body.dataset.view = 'lobby'
  void refreshRegions?.()
  if (state) receive(state)
}
el('ready').onclick = () => {
  if (state?.stage !== 'lobby') return
  const starting = state.countdown !== null
  if (!starting) music.cue('select')
  net.send({ type: starting ? 'start' : 'computer' })
}
el('help').onclick = () =>
  showDialog(
    view() === 'battle',
    !!state?.battle &&
      state.battle.winner === null &&
      !!state.players.find((p) => p.id === net.id && p.troops > 0),
    net,
    music
  )
el('skip').onclick = finishIntro
function tool(id: string, title: string, symbol: string) {
  const button = el(id)
  button.title = title
  button.setAttribute('aria-label', title)
  button.innerHTML = icon(symbol)
}
function soundButton(on: boolean) {
  el('sound').toggleAttribute('data-invite', music.invite)
  tool('sound', on ? 'Mute sound' : 'Enable sound', on ? 'sound' : 'muted')
}
soundButton(music.enabled)
el('sound').onclick = () => soundButton(music.toggle())
function unlock(event: Event) {
  if (!event.isTrusted || el('sound').contains(event.target as Node)) return
  soundButton(music.unlock())
  document.removeEventListener('pointerdown', unlock, true)
  document.removeEventListener('keydown', unlock, true)
}
document.addEventListener('pointerdown', unlock, true)
document.addEventListener('keydown', unlock, true)
if (!document.fullscreenEnabled) el('full').hidden = true
el('full').onclick = () => {
  ;(document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen()
  ).catch(() => {})
}
document.onfullscreenchange = () =>
  tool(
    'full',
    document.fullscreenElement ? 'Exit full screen' : 'Full screen',
    document.fullscreenElement ? 'exit' : 'full'
  )
window.addEventListener('keydown', (e) => {
  if (dialog.open) return
  if (e.key !== 'Escape' && e.target instanceof Node && el('tools').contains(e.target)) return
  if (view() === 'intro' && ['Escape', 'Enter', ' '].includes(e.key)) {
    e.preventDefault()
    finishIntro()
  }
})
function frame(t: number) {
  if (view() === 'lobby' || view() === 'loading') motes(t * 0.001)
  const dt = Math.min(0.08, (t - last) / 1000)
  last = t
  if (view() === 'intro') {
    const sec = Math.max(0, (t - introAt) * 0.001)
    music.sync('title', sec)
    if (sec >= FILM) finishIntro()
    else {
      const title = field.intro(sec)
      el('caption').style.opacity = String(title)
      el('film-progress').style.transform = 'scaleX(' + sec / FILM + ')'
    }
  } else if (view() === 'lobby') music.sync('lobby')
  else if (view() === 'battle' && state?.battle) {
    battle.frame(t * 0.001, dt)
    pacing.frame(t)
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
function loadField(intro: boolean) {
  document.body.dataset.view = 'loading'
  void Field.create(el('world') as HTMLCanvasElement)
    .then((result) => {
      field = result
      if (mode !== 'browse') battle = new BattleUI(field, net, music)
      if (intro) startIntro()
      else finishIntro()
    })
    .catch((e) => {
      console.error(e)
      el('error').hidden = false
      el('error').textContent = 'Could not load the battlefield. Enable WebGL 2 and reload the page.'
    })
}
if (path === '/regions') finishIntro()
else loadField(landing)
