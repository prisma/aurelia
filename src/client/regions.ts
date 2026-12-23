import { regionName, type Directory, type RegionRow } from '../game/regions'
import { timeString } from '../game/shared'
import { icon } from './art'
import { el } from './menu'

const numeral = ['I', 'II', 'III', 'IV', 'V']

// Keep anchors stable while the clock and counts change so polling preserves focus.
function row(id: RegionRow['id'], index: number) {
  const a = document.createElement('a')
  a.className = 'region'
  a.dataset.region = id
  a.innerHTML = `<span class="vexillum" aria-hidden="true"><b>${numeral[index]}</b></span>
    <span class="province"><strong></strong><small></small></span>
    <span class="situation"><span></span><small></small></span>
    <span class="enter"></span>`
  a.querySelector('.province strong')!.textContent = regionName(id)
  a.querySelector('.province small')!.textContent = id === 'local' ? 'This server' : id
  el('region-list').appendChild(a)
  return a
}

function paint(a: HTMLAnchorElement, { status: s, url, id }: RegionRow, seconds: number) {
  const stage = s?.stage ?? 'offline'
  const watching = stage === 'battle'
  const full = s && s.waiting >= s.capacity
  const label = !s ? 'Offline' : stage === 'result' ? 'Ending' : watching ? 'Watch' : full ? 'Full' : 'Join'
  const link = s && stage !== 'result' && !full ? url + (watching ? '/watch' : '/play') : null
  if (a.getAttribute('href') !== link) {
    if (link) a.href = link
    else a.removeAttribute('href')
  }
  if (a.dataset.stage !== stage || a.dataset.action !== label) {
    a.dataset.stage = stage
    a.dataset.action = label
    a.setAttribute('aria-disabled', String(!link))
    const button = a.querySelector('.enter')!
    button.innerHTML = (watching ? icon('eye') : '') + label + (link && !watching ? icon('next') : '')
  }
  const title = !s
    ? 'Unavailable'
    : watching
      ? 'In battle'
      : stage === 'result'
        ? 'Battle over'
        : s.waiting + ' / ' + s.capacity + ' waiting'
  const detail = !s
    ? 'Retrying…'
    : watching
      ? s.players + ' armies · ' + timeString((s.elapsed ?? 0) + seconds)
      : stage === 'result'
        ? 'Returning to lobby'
        : s.countdown !== null
          ? (s.computers ? '+ CPU · ' : 'Starts in ') + timeString(Math.max(1, s.countdown - seconds))
          : ''
  const status = a.querySelector('.situation span')!
  const sub = a.querySelector('.situation small')!
  if (status.textContent !== title) status.textContent = title
  if (sub.textContent !== detail) sub.textContent = detail
  const description = label + ' · ' + regionName(id) + ' · ' + title + (detail ? ' · ' + detail : '')
  if (a.getAttribute('aria-label') !== description) a.setAttribute('aria-label', description)
}

export function regionList() {
  const available = el('availability')
  const ids = document.body.dataset.regions!.split(' ') as RegionRow['id'][]
  const rows = ids.map((id, index) => {
    const a = row(id, index)
    a.querySelector('.situation span')!.textContent = 'Checking…'
    a.querySelector('.enter')!.textContent = '—'
    a.setAttribute('aria-disabled', 'true')
    return { id, a, pending: false, sampled: 0, data: undefined as RegionRow | undefined }
  })
  const visible = () => !document.hidden && document.body.dataset.view === 'lobby'
  const summary = () => {
    const online = rows.filter((r) => r.data?.status).length
    const title = online
      ? online + (online === 1 ? ' region' : ' regions') + ' online'
      : rows.some((r) => !r.data)
        ? 'Checking regions…'
        : 'Reconnecting to regions…'
    const node = available.querySelector('span')!
    if (node.textContent !== title) node.textContent = title
    available.classList.toggle('online', online > 0)
  }
  // Interpolate the displayed seconds only. Joining and watching always
  // depend on the server stage, even if the countdown reaches its end.
  const render = () => {
    if (!visible()) return
    for (const r of rows) if (r.data) paint(r.a, r.data, Math.floor((performance.now() - r.sampled) / 1000))
  }
  const poll = async (r: (typeof rows)[number]) => {
    if (r.pending) return
    r.pending = true
    try {
      const res = await fetch('/api/regions?region=' + encodeURIComponent(r.id), {
        cache: 'no-store',
        signal: AbortSignal.timeout(11500),
      })
      if (!res.ok) throw Error('Service unavailable')
      const data = ((await res.json()) as Directory).regions[0]
      if (data?.id !== r.id) throw Error('Region mismatch')
      r.data = data
    } catch {
      r.data = { id: r.id, url: '', status: null }
    } finally {
      r.pending = false
      r.sampled = performance.now()
      paint(r.a, r.data!, 0)
      summary()
    }
  }
  const refresh = () => {
    if (visible()) for (const r of rows) void poll(r)
  }
  document.body.classList.add('directory')
  el('lobby').hidden = true
  el('regions').hidden = false
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) refresh()
  })
  document.addEventListener('visibilitychange', refresh)
  window.setInterval(refresh, 2600)
  window.setInterval(render, 500)
  return refresh
}
