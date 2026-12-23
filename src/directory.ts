import { CAPACITY } from './game/shared'
import { regionIds, type Directory, type LobbyStatus, type Region, type RegionRow } from './game/regions'
import type { Room } from './game/room'

// Public summaries are projections. Never serialize seats, orders, tokens or battle frames here.
export function lobby(room: Room, region: string, now: number): LobbyStatus {
  const { stage, countdown, players, battle } = room.snapshot(now)
  const computers = players.filter((p) => p.bot).length
  let spectators = 0
  if (battle) for (const peer of room.peers) if (peer.id === null) spectators++
  return {
    region,
    stage: stage === 'lobby' ? (countdown === null ? 'waiting' : 'countdown') : stage,
    waiting: battle ? 0 : players.length - computers,
    players: players.length,
    computers,
    capacity: CAPACITY,
    spectators,
    countdown,
    elapsed: battle ? Math.floor(battle.time) : null,
  }
}

// Origins are fixed at startup. No query parameter, Host header, redirect or
// response from another region can change the target of a request or link.
export function origins(region: string, json?: string) {
  if (!json && region === 'local') return []
  const config: Record<string, unknown> = JSON.parse(json ?? '{}')
  const targets: { id: Region; url: string }[] = []
  const used = new Set<string>()
  for (const id of regionIds) {
    if (!Object.hasOwn(config, id)) continue
    const value = config[id]
    const url = typeof value === 'string' && URL.parse(value)
    if (
      !url ||
      (url.protocol !== 'https:' &&
        !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) ||
      url.origin !== value ||
      used.has(url.origin)
    )
      throw Error('Invalid regional origin for ' + id)
    used.add(url.origin)
    targets.push({ id, url: url.origin })
  }
  if (!targets.some((entry) => entry.id === region) || Object.keys(config).length !== targets.length)
    throw Error('Check AURELIA_REGION and AURELIA_REGIONS')
  return targets
}

function publicStatus(id: Region, value: LobbyStatus): LobbyStatus {
  const { region, stage, waiting, players, computers, capacity, spectators, countdown, elapsed } = value
  if (
    region !== id ||
    !['waiting', 'countdown', 'battle', 'result'].includes(stage) ||
    capacity !== CAPACITY ||
    ![waiting, players, computers].every((n) => Number.isInteger(n) && n >= 0 && n <= capacity) ||
    !Number.isSafeInteger(spectators) ||
    spectators < 0 ||
    (countdown !== null && !Number.isSafeInteger(countdown)) ||
    (elapsed !== null && !Number.isSafeInteger(elapsed))
  )
    throw Error('Invalid lobby response')
  return { region, stage, waiting, players, computers, capacity, spectators, countdown, elapsed }
}

async function lookup(id: Region, url: string): Promise<LobbyStatus | null> {
  // A pooled connection can go away between visits. Give idempotent reads
  // one fresh connection on a timeout, dropped request or server error.
  for (const attempt of [
    { timeout: 2400, reuse: true },
    { timeout: 5800, reuse: false },
  ]) {
    try {
      const response = await fetch(url + '/api/lobby', {
        redirect: 'manual',
        keepalive: attempt.reuse,
        signal: AbortSignal.timeout(attempt.timeout),
      })
      if (response.ok) return publicStatus(id, (await response.json()) as LobbyStatus)
      await response.body?.cancel()
      if (response.status < 500) return null
    } catch {
      // A missing region is represented by a null status, never zero players.
    }
  }
  return null
}

export function directory(region: string, config: string | undefined, here: () => LobbyStatus) {
  const targets = origins(region, config)
  // Coalesce requests from simultaneous visitors. No background polling when
  // nobody is on the directory, and no recursive calls to other directories.
  const cache = new Map<Region, { until: number; pending: Promise<LobbyStatus | null> }>()
  const remote = (id: Region, url: string) => {
    const prev = cache.get(id)
    if (prev && Date.now() < prev.until) return prev.pending
    const pending = lookup(id, url)
    const entry = { until: Infinity, pending }
    cache.set(id, entry)
    void pending.then(() => {
      entry.until = Date.now() + 1200
    })
    return pending
  }
  // The browser may request a single configured row so a distant service
  // cannot delay every other Join button. A plain GET returns the full list.
  async function read(only?: string): Promise<Directory> {
    if (!targets.length)
      return { region, regions: only && only !== 'local' ? [] : [{ id: 'local', url: '', status: here() }] }
    const selected = only ? targets.filter((target) => target.id === only) : targets
    const regions = await Promise.all(
      selected.map(async ({ id, url }): Promise<RegionRow> => ({
        id,
        url,
        status: id === region ? here() : await remote(id, url),
      }))
    )
    return { region, regions }
  }
  return { read, ids: targets.length ? targets.map((t) => t.id) : ['local'] }
}
