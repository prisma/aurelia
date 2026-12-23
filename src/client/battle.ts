import {
  ARMY_SIZE,
  DRAW,
  CORPS,
  HOUSES,
  openingSeconds,
  RALLY,
  TIME_LIMIT,
  RALLY_DURATION,
  RALLY_BONUS,
  clamp,
  distance,
  strength,
  timeString,
  within,
} from '../game/shared'
import type { Battle, Formation, Order, Phase, Point } from '../game/shared'
import type { Field } from '../world/scene'
import { inspection, reviewTime } from '../world/flyover'
import { quarry } from '../world/follow'
import type { Connection } from './session'
import type { Soundscape } from './audio'
import { el } from './menu'
import { icon, kinds } from './art'
import { Minimap } from './map'

import { contact } from './contact'
function write(node: HTMLElement, value: string) {
  if (node.textContent !== value) node.textContent = value
}
function button(id: string, svg: string, label: string) {
  return `<button id="${id}" title="${label}" aria-label="${label}">${icon(svg)}<span>${label.split(' ·')[0]}</span></button>`
}
const activity: Partial<Record<Phase, string>> = {
  charge: 'Charging',
  flank: 'Flanking',
  wheel: 'Wheeling',
  broken: 'Broken',
  regroup: 'Regrouping',
  skirmish: 'Skirmishing',
  flee: 'Fleeing',
  halted: 'Holding',
  volley: 'Volley',
}
const slots = [
  [0, 0],
  [0, -2.17],
  [2.14, 0],
  [-2.14, 0],
  [0, 2.17],
  [2.14, -2.17],
  [-2.14, -2.17],
  [0, -4.34],
  [2.14, 2.17],
  [-2.14, 2.17],
  [4.28, 0],
  [-4.28, 0],
  [2.14, -4.34],
  [-2.14, -4.34],
  [0, 4.34],
  [2.14, 4.34],
  [-2.14, 4.34],
]
const panels = ['ranks', 'battle-status', 'tools', 'mini', 'cards', 'orders', 'traffic', 'spectator']
const nameFor = (id: number, bot: boolean) => HOUSES[id].name + (bot ? ' · CPU' : '')
const topPosition = (p: Point, field: Field) => field.screen(p, Math.max(6.8, field.zoom * 0.075))

type Anchor = { slot: number; dx: number; dy: number; hold: number; transform?: string; alpha?: number }

export class BattleUI {
  private selected = new Set<number>()
  private keys = new Set<string>()
  private map: Minimap
  private world = el('world') as HTMLCanvasElement
  private drag?: {
    id: number
    x: number
    y: number
    lastX: number
    lastY: number
    mode: number
    moved: boolean
  }
  private b!: Battle
  private samples: Battle[] = []
  private renderTime = 0
  private reviewStarted = 0
  private received = 0
  private me: number | null = null
  private units: Formation[] = []
  private mine: Formation[] = []
  private markers: HTMLElement[] = []
  private lastNotice = 0
  private lastMap = 0
  private lastAlert = new Map<number, number>()
  private flashed = new Map<number, number>()
  private casualties = new Map<number, { time: number; count: number }>()
  private firstOrder = false
  private lastTap = 0
  private lastKey = ''
  private showResult = false
  private lastLayout = -1
  private anchors: Anchor[] = []
  private bounds?: DOMRect[]
  private tracking?: Formation
  private followSelection = false

  constructor(
    private field: Field,
    private net: Connection,
    private sound: Soundscape
  ) {
    this.map = new Minimap(document.querySelector('#mini canvas')!)
    // Measure the panels only when their geometry changes. Reading layout on every animation
    // frame forces a synchronous reflow when the score or a cohort's strength changes.
    const invalidate = () => {
      this.bounds = undefined
    }
    const changed = new ResizeObserver(invalidate)
    for (const name of panels) changed.observe(el(name))
    // The network panel can appear between two frames, before the next resize notification.
    new MutationObserver(invalidate).observe(el('traffic'), { attributeFilter: ['hidden'] })
    window.addEventListener('resize', invalidate)
    this.bind()
  }
  private init(b: Battle) {
    this.map.expand(false)
    this.stopTracking()
    this.me = this.net.id
    document.body.classList.toggle('spectating', this.me === null)
    el('mini').querySelector('small')!.textContent =
      this.me === null ? 'Click to look' : 'Click to look · Right-click to march'
    el('command').firstChild!.textContent = this.me === null ? 'Return to overview ' : 'Return to command '
    this.b = b
    this.showResult = false
    this.firstOrder = false
    this.selected.clear()
    this.keys.clear()
    this.drag = undefined
    this.lastAlert.clear()
    this.flashed.clear()
    this.casualties.clear()
    this.samples = []
    this.renderTime = b.time
    this.reviewStarted = performance.now() / 1000 - b.time
    this.units = b.formations.map((f) => ({ ...f }))
    this.mine = this.units.filter((f) => f.owner === this.me)
    this.anchors = []
    this.bounds = undefined
    this.field.begin(b, this.me)
    el('result').hidden = true
    el('select-box').hidden = true
    el('notice').hidden = true
    el('follow-switch').innerHTML = this.mine
      .map(
        (f) =>
          `<button id="watch-${f.kind}" aria-label="Follow ${CORPS[f.kind].name}" title="${f.kind + 1} · ${CORPS[f.kind].name}"><kbd>${f.kind + 1}</kbd>${icon(kinds[f.kind])}</button>`
      )
      .join('')
    for (const f of this.mine) el('watch-' + f.kind).onclick = (e) => this.select(f, e.shiftKey)
    el('cards').innerHTML = this.mine
      .map((f) => {
        const k = f.kind,
          def = CORPS[k]
        return `<button class="card" id="card-${k}" title="${def.name} · ${def.note}" aria-label="${def.name}">
        <span class="portrait" style="background-position:${k * 25}% 45%"></span>
        <kbd>${k + 1}</kbd><span class="badge"></span>
        <span class="under-fire" aria-hidden="true">${icon('shield')}</span>
        <span class="card-base"><span class="phase"></span><strong></strong><small>${def.name}</small><i></i></span><span class="impact"></span>
      </button>`
      })
      .join('')
    if (b.opening && this.mine.length) {
      // Decode the shared portrait sheet before the first command frame.
      // CSS can still load the sheet if the speculative decode is evicted.
      const portraits = new Image()
      portraits.src = '/art/cohorts.webp'
      void portraits.decode().catch(() => {})
    }
    for (const f of this.mine) {
      const card = el('card-' + f.kind)
      card.onclick = (e) => this.select(f, e.shiftKey)
      card.ondblclick = () => {
        if (!this.tracking) this.focus(f)
      }
    }
    el('orders').innerHTML = this.mine.length
      ? [
          button('engage', 'swords', 'Engage · G · Advance and attack with selected cohorts or the whole army'),
          button('all', 'all', 'Select all · Shift A'),
          button('stop', 'stop', 'Halt · Shift S'),
          button('brace', 'shield', 'Brace · B · Hold ground and reduce damage'),
          button(
            'rally',
            'rally',
            `Rally · R · +${RALLY_BONUS * 100}% damage for ${RALLY_DURATION} seconds during combat`
          ),
        ].join('')
      : ''
    if (this.mine.length) {
      el('engage').onclick = () => this.engage()
      el('all').onclick = () => this.all()
      el('stop').onclick = () => this.order('stop')
      el('brace').onclick = () => this.order('brace')
      el('rally').onclick = () => this.order('rally')
    }
    el('ranks').innerHTML = b.players
      .map(
        (
          p
        ) => `<div class="rank" title="Soldiers remaining" style="--team:${HOUSES[p.id].color}" id="player-${p.id}">
      <i></i><span>${nameFor(p.id, p.bot)}${p.id === this.me ? ' <b>You</b>' : ''}</span><strong></strong>
    </div>`
      )
      .join('')
    el('battle-status').innerHTML = `<div id="clock" title="Time remaining"></div>
      ${icon('swords')}<div class="survival"><strong>Last army standing</strong><small id="remaining"></small></div>`
    el('markers').replaceChildren()
    this.markers = this.units.map((f) => {
      const mark = document.createElement('button')
      mark.className = 'standard' + (f.owner === this.me ? ' friendly' : '')
      mark.title = HOUSES[f.owner].name + ' · ' + CORPS[f.kind].name
      mark.setAttribute('aria-label', mark.title)
      mark.style.setProperty('--team', HOUSES[f.owner].cloth)
      mark.innerHTML = `<i></i><span>${icon(kinds[f.kind])}</span><b class="lost" aria-hidden="true"></b>`
      mark.onclick = (e) => this.press(f, e.shiftKey)
      mark.oncontextmenu = (e) => {
        e.preventDefault()
        this.press(f, e.shiftKey)
      }
      mark.ondblclick = () => this.focus(f)
      el('markers').appendChild(mark)
      return mark
    })
    this.hint()
  }
  // DOM reflects the latest authoritative snapshot. Only drawing positions are interpolated.
  state(b: Battle, fresh: boolean) {
    if (fresh || this.me !== this.net.id || !this.b || b.serial !== this.b.serial) this.init(b)
    const previous = this.b
    if (previous.opening !== b.opening || previous === b) {
      const locked = !!b.opening
      document.body.classList.toggle('opening', locked)
      el('opening').hidden = !locked
      el('game').inert = locked
      if (locked) el('traffic').hidden = true
      if (previous.opening && !locked) {
        this.sound.cue('start')
      }
    }
    const exchange = contact(previous, b, this.me)
    this.sound.strikes(exchange)
    this.b = b
    this.received = performance.now()
    if (this.samples.at(-1)?.time === b.time) this.samples.pop()
    this.samples.push(b)
    if (this.samples.length > 5) this.samples.shift()
    const threatened = new Set(b.formations.map((f) => f.fighting))
    for (const f of b.formations) {
      const local = this.units[f.id]
      const { x, z, angle } = local
      const warp = distance(local, f) > 12 || !local.hp
      Object.assign(local, f, warp ? {} : { x, z, angle })
      // Consumed waypoints disappear from the next JSON snapshot.
      local.crossing = f.crossing
      if (!f.hp) this.selected.delete(f.id)
      const mark = this.markers[f.id]
      const prior = previous.formations[f.id]
      const updated = previous === b || f.hp !== prior.hp
      const changed = previous === b || f.phase !== prior.phase || f.screen !== prior.screen
      const cover = f.screen === undefined ? '' : f.screen === null ? 'Exposed' : 'Screened'
      const phase = f.phase ?? 'formed'
      if (updated) {
        mark.style.setProperty('--life', f.hp + '%')
        const diff = strength(prior) - strength(f)
        if (diff > 0 && f.hp && !this.tracking) {
          const last = this.casualties.get(f.id)
          const count = (last && b.time - last.time < 0.75 ? last.count : 0) + diff
          this.casualties.set(f.id, { time: b.time, count })
          const lost = mark.querySelector('.lost')!
          write(lost as HTMLElement, '−' + count)
          for (const a of lost.getAnimations()) a.cancel()
          lost.animate(
            [
              { opacity: 1, transform: 'translateY(0)' },
              { opacity: 1, transform: 'translateY(-.38rem)', offset: 0.54 },
              { opacity: 0, transform: 'translateY(-1.18rem)' },
            ],
            1270
          )
        }
      }
      if (changed) {
        mark.classList.toggle('retreat', phase === 'flee' || phase === 'broken')
      }
      if (updated || changed || f.cohesion !== prior.cohesion) {
        mark.title = [
          HOUSES[f.owner].name,
          CORPS[f.kind].name,
          strength(f) + ' left',
          cover,
          activity[phase] ?? (phase === 'melee' ? 'In combat' : ''),
          'Cohesion ' + (f.cohesion ?? 100) + '%',
        ]
          .filter(Boolean)
          .join(' · ')
      }
      mark.classList.toggle('clash', f.fighting !== null)
      if (f.owner !== this.me) continue
      const card = el('card-' + f.kind) as HTMLButtonElement
      if (changed || (!f.hp && updated)) {
        card.dataset.phase = phase
        card.dataset.cover = cover
        const label =
          cover && (phase === 'formed' || phase === 'volley' || phase === 'melee') ? cover : activity[phase]
        write(card.querySelector('.phase')!, f.hp ? (label ?? '') : '')
        if (changed && previous !== b && f.hp && !this.tracking) {
          if (phase === 'flee') this.notice(CORPS[f.kind].name + ' are fleeing')
          if (phase === 'halted') this.notice(CORPS[f.kind].name + ' have stopped · Awaiting orders')
          if (phase === 'broken') this.notice(CORPS[f.kind].name + ' broke formation')
        }
      }
      const underFire = (threatened.has(f.id) || b.time - (f.hitAt ?? -10) < 1.55) && f.hp > 0
      mark.classList.toggle('threatened', underFire)
      if (changed || underFire !== card.classList.contains('threatened')) {
        card.classList.toggle('threatened', underFire)
        const def = CORPS[f.kind]
        const protection = f.screen != null ? 'Screened by ' + CORPS[b.formations[f.screen].kind].name : cover
        card.title = [def.name, underFire ? 'Under attack' : '', protection, def.note]
          .filter(Boolean)
          .join(' · ')
        card.setAttribute(
          'aria-label',
          [def.name, underFire ? 'Under attack' : '', protection].filter(Boolean).join(', ')
        )
      }
      if (updated) {
        card.disabled = !f.hp
        ;(el('watch-' + f.kind) as HTMLButtonElement).disabled = !f.hp
        card.style.setProperty('--life', f.hp + '%')
      }
      write(card.querySelector('strong')!, f.hp ? String(strength(f)) : 'Fallen')
      if (!f.hp && previous.formations[f.id].hp > 0) this.notice(CORPS[f.kind].name + ' have fallen')
      const action = f.fighting !== null ? 'swords' : f.brace ? 'shield' : f.moving ? 'skip' : ''
      const badge = card.querySelector('.badge') as HTMLElement
      if (action !== badge.dataset.action) {
        badge.dataset.action = action
        badge.innerHTML = action ? icon(action) : ''
      }
    }
    for (const p of b.players) {
      const row = el('player-' + p.id)
      row.classList.toggle('away', !p.online && !p.bot)
      row.classList.toggle('eliminated', !p.troops)
      if (previous === b || p.troops !== previous.players.find((q) => q.id === p.id)?.troops)
        row.style.setProperty('--troops', (p.troops * 100) / ARMY_SIZE + '%')
      write(row.querySelector('strong')!, p.troops ? String(p.troops) : 'Out')
    }
    write(el('clock'), timeString(Math.ceil(TIME_LIMIT - b.time)))
    const left = b.players.filter((p) => p.troops > 0).length
    write(el('remaining'), left === 1 ? 'One army left' : left + ' armies left')
    for (const p of b.players) {
      if (!p.troops && previous.players.some((q) => q.id === p.id && q.troops))
        this.notice(
          p.id === this.me
            ? 'Your army has fallen'
            : HOUSES[p.id].name + (p.resigned ? ' conceded' : ' has fallen')
        )
    }
    // Highlight each affected card even when simultaneous contacts share one sound.
    for (const { source } of exchange.outgoing) {
      if (b.time - (this.flashed.get(source.id) ?? -20) < 1.26) continue
      this.flashed.set(source.id, b.time)
      const badge = el('card-' + source.kind).querySelector('.badge')!
      badge.animate(
        [
          { color: '#fff', background: '#aa7212' },
          { color: '#fbd073', background: '#0d0a07d1' },
        ],
        580
      )
    }
    for (const { target } of exchange.incoming) {
      if (target.hp <= 0 || b.time - (this.flashed.get(target.id + 100) ?? -20) < 1.6) continue
      this.flashed.set(target.id + 100, b.time)
      const card = el('card-' + target.kind)
      card.querySelector('.impact')!.animate([{ opacity: 1 }, { opacity: 0 }], 820)
      this.markers[target.id]
        .querySelector('i')!
        .animate([{ backgroundColor: '#ff2c18', filter: 'brightness(2.4)' }, {}], 570)
      if (b.time - (this.lastAlert.get(target.id) ?? -20) > 12 && performance.now() - this.lastNotice > 3100) {
        this.notice(CORPS[target.kind].name + ' under attack')
      }
      this.lastAlert.set(target.id, b.time)
    }
    this.refresh()
    if (b.winner !== null && !this.showResult) this.finish()
  }
  private finish() {
    this.stopTracking()
    this.map.expand(false)
    this.showResult = true
    this.sound.sync(this.ending())
    ;(el('dialog') as HTMLDialogElement).close()
    const b = this.b,
      w = b.winner!
    const title = w === DRAW ? 'Draw' : w === this.me ? 'Victory' : this.me === null ? 'Battle over' : 'Defeat'
    el('result').innerHTML =
      `<div class="panel"><div class="result-eagle">${icon('eagle').replaceAll('metal', 'resultMetal')}</div>
      <h2>${title}</h2>
      <p>${w === DRAW ? '' : HOUSES[w].name + ' won · '}${b.reason} · ${timeString(b.time)}</p>
      <dl>${b.players
        .slice()
        .sort((a, c) => c.troops - a.troops)
        .map(
          (p) => `<dt>${nameFor(p.id, p.bot)}${p.id === this.me ? ' (you)' : ''}</dt>
      <dd>${p.resigned ? 'Conceded' : p.troops ? p.troops + (p.troops === 1 ? ' survivor' : ' survivors') : 'Eliminated'}</dd>`
        )
        .join('')}</dl>
      ${this.me === null ? '<a href="/regions" class="primary">Back to regions</a>' : '<button id="again" class="primary">Return to lobby</button>'}</div>`
    el('result').hidden = false
    if (el('again')) el('again').onclick = () => this.net.send({ type: 'again' })
  }
  private ending() {
    const w = this.b.winner
    return this.me === null || w === DRAW ? 'result' : w === this.me ? 'victory' : 'defeat'
  }
  private notice(s: string) {
    el('notice').textContent = s
    el('notice').hidden = false
    this.lastNotice = performance.now()
  }
  private hint() {
    const msg = el('instruction')
    const spectating = !this.mine.some((f) => f.hp > 0)
    if (this.followSelection && !this.tracking) {
      msg.hidden = false
      write(msg, 'Select one cohort to follow · F to cancel')
      return
    }
    msg.hidden = !spectating && this.firstOrder
    write(
      msg,
      spectating
        ? this.mine.length
          ? 'Army eliminated · Spectating'
          : 'Click a banner to follow · F to return'
        : this.selected.size
          ? 'Click the ground to march or an enemy to attack'
          : 'Select a cohort below or press G to engage with your army'
    )
  }
  private refresh() {
    this.hint()
    if (!this.mine.length) return
    for (const f of this.mine) {
      const picked = this.selected.has(f.id)
      el('card-' + f.kind).classList.toggle('selected', picked)
      this.markers[f.id].classList.toggle('selected', picked)
    }
    const ready = this.mine.filter((f) => f.hp > 0)
    const group = this.mine.filter((f) => this.selected.has(f.id))
    const p = this.b.players.find((p) => p.id === this.me)!
    const cd = Math.max(0, Math.ceil(p.rallied + RALLY - this.b.time))
    for (const key of ['stop', 'brace']) (el(key) as HTMLButtonElement).disabled = !group.length
    el('brace').classList.toggle('active', !!group.length && group.every((f) => f.brace))
    const active = Math.ceil(p.rallied + RALLY_DURATION - this.b.time)
    ;(el('rally') as HTMLButtonElement).disabled = cd > 0 || !ready.some((f) => f.fighting !== null)
    el('rally').classList.toggle('active', active > 0)
    ;(el('engage') as HTMLButtonElement).disabled = !ready.length
    write(
      el('rally').querySelector('span')!,
      active > 0 ? '+' + RALLY_BONUS * 100 + '% · ' + active : cd ? timeString(cd) : 'Rally'
    )
    ;(el('all') as HTMLButtonElement).disabled = !ready.length
    el('all').classList.toggle('active', !!ready.length && ready.length === group.length)
  }
  private press(f: Formation, multi: boolean) {
    if (this.me === null) this.follow(f)
    else if (this.me === f.owner) this.select(f, multi)
    else if (this.selected.size) this.order('attack', { target: f.id })
    else this.focus(f)
  }
  private select(f: Formation, multi = false) {
    if (!f.hp || f.owner !== this.me) return
    if (multi && this.followSelection) this.stopTracking()
    if (!multi) this.selected.clear()
    if (multi && this.selected.has(f.id)) this.selected.delete(f.id)
    else this.selected.add(f.id)
    this.sound.cue()
    this.refresh()
    if (this.followSelection && !multi) this.follow(f)
  }
  private all() {
    if (this.followSelection) this.stopTracking()
    for (const f of this.mine) if (f.hp) this.selected.add(f.id)
    this.sound.cue()
    this.refresh()
  }
  private engage() {
    if (!this.mine.some((f) => f.hp > 0)) return
    if (!this.selected.size) for (const f of this.mine) if (f.hp > 0) this.selected.add(f.id)
    this.order('engage')
    this.refresh()
  }
  private order(type: Order['type'], extra: Partial<Order> = {}) {
    if (this.b.opening || this.showResult || !this.net.online || !this.mine.length) return
    if (type !== 'rally' && !this.selected.size) return
    if (type === 'rally' && (el('rally') as HTMLButtonElement).disabled) return
    this.net.send({ type, ids: Array.from(this.selected), ...extra })
    this.sound.cue(type === 'move' ? 'march' : type)
    this.firstOrder = true
    this.hint()
    if (type === 'rally') this.notice(`Rally · +${RALLY_BONUS * 100}% damage for ${RALLY_DURATION}s`)
    if (type === 'engage') this.notice('Advancing on the enemy')
    if (type === 'attack') this.notice('Attack ' + CORPS[this.units[extra.target!].kind].name.toLowerCase())
  }
  private move(p: Point) {
    this.order('move', within(p.x, p.z))
  }
  private focus(p: Point) {
    this.field.focus(p, clamp(this.field.zoom, 54, 152))
  }
  private focusGroup() {
    const list = this.mine.filter((f) => f.hp > 0 && (!this.selected.size || this.selected.has(f.id)))
    if (list.length)
      this.focus({
        x: list.reduce((s, f) => s + f.x, 0) / list.length,
        z: list.reduce((s, f) => s + f.z, 0) / list.length,
      })
  }
  private toggleFollow() {
    if (this.followSelection) return this.stopTracking()
    if (!this.active()) return
    this.followSelection = true
    el('follow').setAttribute('aria-pressed', 'true')
    el('follow').title = 'Cancel follow selection · F'
    const watching = !this.mine.some((f) => f.hp)
    const single = this.selected.size === 1 ? this.mine.find((f) => f.hp && this.selected.has(f.id)) : undefined
    const f = watching ? this.units.find((f) => f.hp) : single
    if (f) this.follow(f)
    else {
      this.hint()
      el('notice').hidden = true
    }
  }
  private follow(f: Formation) {
    if (!f.hp || this.tracking === f || this.b.opening || this.showResult) return
    this.followSelection = true
    this.map.expand(false)
    this.tracking = f
    this.keys.clear()
    this.drag = undefined
    this.field.startTracking(f, this.units)
    el('watching').style.setProperty('--team', HOUSES[f.owner].color)
    for (const choice of this.mine)
      el('watch-' + choice.kind).setAttribute('aria-pressed', String(choice === f))
    el('lead-attack').hidden = el('follow-switch').hidden = f.owner !== this.me
    el('notice').hidden = true
    this.bounds = undefined
    document.body.classList.add('tracking')
    el('command').hidden = false
  }
  private stopTracking() {
    const previous = this.tracking
    if (previous) this.field.stopTracking(previous)
    this.followSelection = false
    el('follow').setAttribute('aria-pressed', 'false')
    el('follow').title = this.net.id === null ? 'Follow a cohort · F' : 'Follow selection · F'
    el('follow').setAttribute('aria-label', this.net.id === null ? 'Follow a cohort' : 'Follow selection')
    this.tracking = undefined
    this.drag = undefined
    this.bounds = undefined
    el('command').hidden = true
    el('notice').hidden = true
    document.body.classList.remove('tracking')
    if (this.b) this.hint()
    if (previous && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      el('game').animate([{ opacity: 0 }, { opacity: 0, offset: 0.46 }, { opacity: 1 }], 820)
  }
  private active() {
    return (
      !this.tracking &&
      document.body.dataset.view === 'battle' &&
      !this.b?.opening &&
      !this.showResult &&
      !(el('dialog') as HTMLDialogElement).open
    )
  }
  // Use the actual visible front, including fighters out beyond the unit's standard.
  private unitAt(x: number, y: number, ground: Point | null, secondary: boolean, multi: boolean) {
    let choice: Formation | undefined,
      best = Infinity
    for (const f of this.units) {
      if (!f.hp || (secondary && this.selected.size && f.owner === this.me)) continue
      let score = Infinity
      const men = this.field.motion.units[f.id] ?? []
      for (const m of men) {
        if (!m.visible || m.fall) continue
        const p = this.field.screen(m, f.kind === 4 ? 1.48 : 0.99)
        if (!p.visible) continue
        const dx = x - p.x,
          dy = y - p.y
        const pixels =
          innerHeight /
          Math.max(1, Math.hypot(m.x - this.field.camera.position.x, m.z - this.field.camera.position.z))
        const rx = clamp(pixels * (f.kind === 4 ? 1.14 : 0.68), 6, 74)
        const ry = clamp(pixels * (f.kind === 4 ? 1.62 : 1.09), 7, 114)
        const d = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry)
        if (d < 1) score = Math.min(score, d)
      }
      if (ground && distance(ground, f) < Math.min(6, f.spread ?? 6)) score = Math.min(score, 1)
      if (!multi && this.selected.size && f.owner !== this.me) score -= 0.21
      if ((multi || !this.selected.size) && f.owner === this.me) score -= 0.12
      if (score < best) {
        best = score
        choice = f
      }
    }
    return choice
  }
  private bind() {
    el('follow').onclick = () => this.toggleFollow()
    el('lead-attack').onclick = () => this.engage()
    el('command').onclick = () => this.stopTracking()
    const board = this.map.board
    const chart = (e: PointerEvent) => {
      const p = this.map.where(e)
      if (e.button === 2) this.move(p)
      else this.field.focus(p)
    }
    board.oncontextmenu = (e) => e.preventDefault()
    board.onpointerdown = (e) => {
      board.setPointerCapture(e.pointerId)
      chart(e)
    }
    board.onpointerup = (e) => {
      if (e.button === 0) this.map.expand(false)
    }
    board.onpointermove = (e) => {
      if (board.hasPointerCapture(e.pointerId) && e.buttons === 1) chart(e)
    }
    this.world.oncontextmenu = (e) => e.preventDefault()
    this.world.onpointerdown = (e) => {
      if (!this.active() && !this.tracking) return
      const { clientX: x, clientY: y } = e
      this.world.setPointerCapture(e.pointerId)
      this.drag = { x, y, lastX: x, lastY: y, id: e.pointerId, mode: e.button, moved: false }
    }
    this.world.onpointermove = (e) => {
      const d = this.drag
      if (!d || d.id !== e.pointerId) return
      const { clientX: x, clientY: y } = e
      if (!d.moved && Math.hypot(x - d.x, y - d.y) < 5) return
      d.moved = true
      if (this.tracking) {
        this.field.orbitBy(((x - d.lastX) * 4.6) / innerWidth, ((y - d.lastY) * 2.14) / innerHeight)
      } else if (this.me === null || d.mode !== 0 || e.pointerType === 'touch') {
        const speed = 0.96 / innerHeight
        this.field.pan((d.lastX - x) * speed, (d.lastY - y) * speed * 1.51)
      } else {
        const box = el('select-box')
        box.hidden = false
        Object.assign(box.style, {
          left: Math.min(x, d.x) + 'px',
          top: Math.min(y, d.y) + 'px',
          width: Math.abs(x - d.x) + 'px',
          height: Math.abs(y - d.y) + 'px',
        })
      }
      d.lastX = x
      d.lastY = y
    }
    this.world.onpointercancel = () => {
      this.drag = undefined
      el('select-box').hidden = true
    }
    this.world.onpointerup = (e) => {
      const d = this.drag
      if (!d || d.id !== e.pointerId) return
      this.drag = undefined
      if (this.tracking) {
        if (!d.moved) {
          const p = this.field.pick(e.clientX, e.clientY)
          const f = this.unitAt(e.clientX, e.clientY, p, d.mode !== 0, e.shiftKey)
          if (f && this.tracking.owner === this.me) this.press(f, e.shiftKey)
          else if (p && d.mode === 2 && this.tracking.owner === this.me) this.move(p)
          else if (f && this.tracking.owner !== this.me) this.follow(f)
        }
        return
      }
      if (!this.active()) return
      el('select-box').hidden = true
      if (d.moved) {
        if (this.me === null || d.mode !== 0 || e.pointerType === 'touch') return
        if (!e.shiftKey) this.selected.clear()
        const inside = (p: Point) => {
          const a = this.field.screen(p, 1.15)
          return (
            a.visible &&
            a.x >= Math.min(d.x, e.clientX) &&
            a.x <= Math.max(d.x, e.clientX) &&
            a.y >= Math.min(d.y, e.clientY) &&
            a.y <= Math.max(d.y, e.clientY)
          )
        }
        for (const f of this.mine) {
          if (!f.hp) continue
          if (inside(f)) this.selected.add(f.id)
          else {
            let found = 0
            const threshold = Math.min(3, strength(f))
            for (const man of this.field.motion.units[f.id] ?? []) {
              if (man.visible && !man.fall && inside(man) && ++found >= threshold) {
                this.selected.add(f.id)
                break
              }
            }
          }
        }
        this.refresh()
        if (this.followSelection) {
          if (this.selected.size === 1 && !e.shiftKey) this.follow(this.units[[...this.selected][0]])
          else this.stopTracking()
        }
      } else {
        const p = this.field.pick(e.clientX, e.clientY)
        const near = this.unitAt(e.clientX, e.clientY, p, d.mode !== 0, e.shiftKey)
        if (near && (near.owner !== this.me || d.mode === 0)) this.press(near, e.shiftKey)
        else if (p && this.selected.size) this.move(p)
        else if (p && d.mode === 0) this.focus(p)
      }
    }
    window.addEventListener(
      'wheel',
      (e) => {
        if (!this.active() && !this.tracking) return
        e.preventDefault()
        const zoom = clamp(e.deltaY * (e.deltaMode === 1 ? 0.045 : 0.0018), -0.32, 0.32)
        if (this.tracking) this.field.trackZoom(zoom)
        else this.field.dolly(zoom)
      },
      { passive: false }
    )
    window.addEventListener('blur', () => this.keys.clear())
    window.addEventListener('keyup', (e) => this.keys.delete(e.code))
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (el('dialog') as HTMLDialogElement).open) return
      if (this.active() && (e.code === 'KeyM' || (e.code === 'Escape' && this.map.expanded))) {
        if (!e.repeat) this.map.expand(!this.map.expanded)
        return
      }
      if (this.followSelection && e.code === 'KeyF') {
        if (e.repeat) return
        this.stopTracking()
        return
      }
      if (this.tracking) {
        if (e.repeat) return
        const k = e.code
        if (/^Digit[1-5]$/.test(k)) {
          const f = this.mine[Number(k.slice(-1)) - 1]
          if (f?.hp) this.select(f, e.shiftKey)
        } else if (k === 'KeyG') this.engage()
        else if (k === 'KeyB') this.order('brace')
        else if (k === 'KeyR') this.order('rally')
        else if (e.shiftKey && k === 'KeyS') this.order('stop')
        else if (e.shiftKey && k === 'KeyA') this.all()
        return
      }
      if (!this.active()) return
      const k = e.code
      if (k === 'Space') e.preventDefault()
      if (e.repeat) return
      if (e.shiftKey && k === 'KeyA') this.all()
      else if (e.shiftKey && k === 'KeyS') this.order('stop')
      else if (k === 'KeyG') this.engage()
      else if (k === 'KeyB') this.order('brace')
      else if (k === 'KeyR') this.order('rally')
      else if (k === 'KeyF') this.toggleFollow()
      else if (k === 'Space') this.focusGroup()
      else if (k === 'Escape') {
        if (this.selected.size) {
          this.selected.clear()
          this.refresh()
        } else el('help').click()
      } else if (/^Digit[1-5]$/.test(k)) {
        const unit = this.mine[Number(k.slice(-1)) - 1]
        if (unit) {
          this.select(unit, e.shiftKey)
          if (!this.tracking && this.lastKey === k && performance.now() - this.lastTap < 400) this.focus(unit)
          this.lastKey = k
          this.lastTap = performance.now()
        }
      } else this.keys.add(k)
    })
  }
  frame(t: number, dt: number) {
    if (!this.active()) this.keys.clear()
    const key = (k: string, alt?: string) => +(this.keys.has(k) || (!!alt && this.keys.has(alt)))
    const dx = key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft')
    const dz = key('KeyS', 'ArrowDown') - key('KeyW', 'ArrowUp')
    if (dx || dz) this.field.pan(dx * dt * 0.82, dz * dt * 0.82)
    this.field.rotate((key('KeyE') - key('KeyQ')) * dt * 1.36)
    if (this.keys.has('Equal') || this.keys.has('Minus')) this.field.dolly(dt * (key('Minus') - key('Equal')))
    const duration = openingSeconds(this.b.players.length)
    if (this.b.opening) {
      // Deployment is frozen. Run the lens and score on one uninterrupted
      // clock, starting at the server's offset even when joining mid-shot.
      // Hold the last frame until the server actually opens command.
      this.renderTime = clamp(t - this.reviewStarted, this.renderTime, duration)
    } else {
      // Interpolate live combat about one server tick behind, stopping at the
      // newest confirmed positions if the connection stalls.
      const newest = this.b.time
      const desired = newest - 0.13 + Math.max(0, performance.now() - this.received) / 1000
      if (newest - this.renderTime > 0.46) this.renderTime = newest - 0.13
      const speed = clamp(1 + (desired - this.renderTime - dt) * 1.8, 0.84, 1.16)
      this.renderTime = Math.min(newest, this.renderTime + dt * speed)
    }
    while (this.samples.length > 2 && this.samples[1].time <= this.renderTime) this.samples.shift()
    const [prev, next = prev] = this.samples
    this.field.motion.sample(prev, next, this.renderTime, dt)
    if (this.b.opening) {
      const clock = reviewTime(this.renderTime, this.b.players.length)
      this.sound.sync('opening', clock)
      const s = this.field.opening(this.units, this.renderTime)
      const item = s < 0 ? null : this.b.players[s]
      const pano = el('panorama')
      const house = item ? HOUSES[item.id] : null
      const name = house?.name ?? 'Aurelian Vale'
      const shot = inspection(clock)
      const scene = s + '/' + (shot?.kind ?? '')
      if (pano.dataset.scene !== scene) {
        pano.dataset.scene = scene
        pano.style.setProperty('--team', house?.color ?? '#d9b673')
        write(pano.querySelector('strong')!, shot ? name + ' · ' + CORPS[shot.kind].name : name)
        write(
          pano.querySelector('span')!,
          item
            ? this.me === item.id
              ? 'Your army'
              : this.me === null
                ? 'Army'
                : 'Enemy army'
            : s === -1
              ? 'Across the valley'
              : 'Last army standing'
        )
        pano.animate(
          [
            { opacity: 0, transform: 'translateX(-.6rem)' },
            { opacity: 1, transform: 'translateX(0)' },
          ],
          540
        )
      }
      write(el('until').querySelector('time')!, timeString(Math.max(1, Math.ceil(duration - this.renderTime))))
      el('opening-progress').style.transform = 'scaleX(' + this.renderTime / duration + ')'
      // Measure the hidden HUD as the view settles so the first interactive
      // frame can position standards without forcing a fresh layout.
      if (!this.bounds && this.renderTime > duration - 0.75) this.layout(t)
      return
    }
    const a = clamp((this.renderTime - prev.time) / Math.max(0.001, next.time - prev.time), 0, 1)
    for (const f of this.units) {
      const from = prev.formations[f.id],
        to = next.formations[f.id]
      if (!from.hp || !f.hp || distance(from, to) > 12) continue
      f.x = from.x + (to.x - from.x) * a
      f.z = from.z + (to.z - from.z) * a
      f.angle = from.angle + Math.atan2(Math.sin(to.angle - from.angle), Math.cos(to.angle - from.angle)) * a
    }
    if (!this.showResult) {
      this.sound.sync('battle', Math.max(0, this.renderTime - duration))
      const basis = this.field.camera.matrixWorld.elements
      this.sound.field(
        this.units,
        this.field.camera.position,
        this.renderTime,
        basis[0],
        basis[2],
        this.field.wading
      )
    } else this.sound.sync(this.ending())
    if (this.tracking) {
      if (this.tracking.hp > 0) {
        const f = this.tracking
        const foe = quarry(f, this.units)
        const caption = (v: Formation) => [HOUSES[v.owner].name, CORPS[v.kind].name, strength(v)].join(' · ')
        write(el('watching'), caption(f))
        write(
          el('manoeuvre'),
          activity[f.phase ?? 'formed'] ??
            (f.phase === 'melee' ? 'In combat' : f.brace ? 'Braced' : f.moving ? 'Advancing' : 'Holding')
        )
        const target = el('pursuit')
        if (foe && target.dataset.unit !== String(foe.id)) {
          target.dataset.unit = String(foe.id)
          target.style.setProperty('--team', HOUSES[foe.owner].color)
        }
        write(target, foe ? caption(foe) : '')
        this.field.track(this.tracking, this.units, this.renderTime, dt)
        return
      }
      this.stopTracking()
      this.notice('Cohort eliminated')
    }
    this.field.tactics.draw(this.units, this.selected, this.renderTime, this.field.zoom)
    this.field.play(this.units, this.renderTime, dt)
    this.layout(t)
    this.lastLayout = t
    if (t - this.lastMap > 0.064) {
      this.map.draw(this.field, this.units, this.selected)
      this.lastMap = t
    }
    if (performance.now() - this.lastNotice > 3150 && !el('notice').hidden) el('notice').hidden = true
  }
  private layout(t: number) {
    // Keep standards attached to the moving scene at the full display rate.
    // Read layout before changing any marker and keep the last style in JS.
    const width = innerWidth,
      height = innerHeight
    const s = clamp(width * 0.011, 14, 64)
    const bounds = (this.bounds ??= panels
      .map((name) => el(name).getBoundingClientRect())
      .filter((r) => r.width && r.height))
    const occupied: { x: number; y: number; w: number; h: number }[] = []
    const ease = 1 - Math.exp(-(t - this.lastLayout) * 16)
    const place = (id: number, node: HTMLElement, x: number, y: number, scale: number) => {
      const size = s * scale,
        w = size * 1.18,
        h = size * 1.51
      const ox = x,
        oy = y
      if (ox < 0 || ox > width || oy > height + 40) {
        if (!node.hidden) node.hidden = true
        return
      }
      // Keep an assigned spot until it becomes obstructed. Ease the displacement, not
      // the camera motion, so overlapping standards cannot jump between two rows every tick.
      const old = this.anchors[id]
      // Signed distance from the banner to the nearest panel, measured at its actual scale.
      const clearance = () => {
        let gap = Infinity
        for (const r of bounds)
          gap = Math.min(gap, Math.max(r.left - x - w, x - w - r.right, r.top - y, y - 2 * h - r.bottom))
        return gap
      }
      const fits = (idx: number, margin: number) => {
        const [dx, dy] = slots[idx]
        x = clamp(ox + w * dx, w, width - w)
        y = oy + h * dy
        return (
          y >= h * 2 &&
          y <= height + 40 &&
          clearance() >= h * (margin - 0.75) &&
          !occupied.some(
            (p) => Math.abs(p.x - x) < (p.w + w) * margin && Math.abs(p.y - y + h) < (p.h + h) * margin
          )
        )
      }
      let slot = old?.slot ?? 0
      if (!old || (slot !== 0 && t > old.hold && fits(0, 1.17)) || !fits(slot, 0.92)) {
        slot = 0
        while (slot < slots.length && !fits(slot, 1)) slot++
        // In a crowded corner, preserve a nearby slot instead of pinning everything
        // to the last candidate. Banners that pass behind a panel fade at the edge.
        if (slot === slots.length) {
          slot = old?.slot ?? 0
          fits(slot, 1)
        }
      }
      const hidden = y < h * 2 || y > height + 40
      const fresh = !old || node.hidden || t - this.lastLayout > 0.3
      if (node.hidden !== hidden) node.hidden = hidden
      if (!hidden) {
        occupied.push({ x, y: y - h, w, h })
        const dx = x - ox,
          dy = y - oy
        const anchor: Anchor = (this.anchors[id] ??= { slot, dx, dy, hold: 0 })
        if (slot !== anchor.slot) anchor.hold = t + 0.32
        anchor.slot = slot
        anchor.dx += (dx - anchor.dx) * (fresh ? 1 : ease)
        anchor.dy += (dy - anchor.dy) * (fresh ? 1 : ease)
        x = clamp(ox + anchor.dx, w, width - w)
        y = oy + anchor.dy
        const alpha = clamp(clearance() / (0.17 * h), 0, 1)
        if (anchor.alpha !== alpha) {
          anchor.alpha = alpha
          node.style.opacity = String(alpha)
          node.style.pointerEvents = alpha < 0.3 ? 'none' : ''
        }
        const transform =
          'translate(' +
          x.toFixed(1) +
          'px,' +
          y.toFixed(1) +
          'px) translate(-50%,-100%) scale(' +
          scale.toFixed(3) +
          ')'
        if (anchor.transform !== transform) {
          anchor.transform = transform
          node.style.transform = transform
        }
      }
    }
    const cp = this.field.camera.position
    for (const f of this.units) {
      const mark = this.markers[f.id]
      const p = topPosition(f, this.field)
      if (!f.hp || !p.visible) {
        if (!mark.hidden) mark.hidden = true
        continue
      }
      const scale =
        Math.round(40 * clamp(1.39 - Math.hypot(cp.x - f.x, cp.y, cp.z - f.z) / 325, 0.62, 1.1)) / 40
      place(f.id, mark, p.x, p.y, scale)
    }
  }
}
