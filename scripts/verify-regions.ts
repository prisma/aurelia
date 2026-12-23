// Runs against public URLs. Default checks use a read-only socket.
// --battle is an opt-in end-to-end test for *empty* rooms before a demo.
import assert from 'node:assert/strict'
import { packet, STRIDE } from '../src/game/frames'
import { ARMY_SIZE, openingSeconds, type Snapshot } from '../src/game/shared'
import { regionIds, type Directory, type LobbyStatus, type Region } from '../src/game/regions'
import { origins } from '../src/directory'

const [base, mode] = Bun.argv.slice(2)
if (!base || (mode && mode !== '--battle')) throw Error('Usage: bun run verify <lobby-origin> [--battle]')

async function get<T>(url: string): Promise<T> {
  const r = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) })
  assert.ok(r.ok, url + ' returned ' + r.status)
  return (await r.json()) as T
}

// The shared tsconfig includes DOM types. Use Bun's additional header option
// to exercise the same Origin check as the browser.
const BunSocket = WebSocket as unknown as new (url: string, options: Bun.WebSocketOptions) => WebSocket
function connect(url: string, spectator: boolean, token = '') {
  const ws = new BunSocket(url.replace(/^http/, 'ws') + '/ws', { headers: { Origin: url } })
  let id: number | null | undefined,
    resume = '',
    latest: Snapshot | undefined,
    latency = 0,
    opened = 0,
    binary = 0
  const frames = new Map<number, number | bigint>()
  const send = (m: object) => ws.send(JSON.stringify(m))
  ws.binaryType = 'arraybuffer'
  ws.onopen = () => {
    opened = performance.now()
    send({ type: 'hello', ranks: 1, role: spectator ? 'spectator' : 'player', token })
    send({ type: 'ping', stamp: opened })
  }
  ws.onmessage = (e) => {
    const data = packet(e.data)
    if (data.type === 'seat') {
      id = data.id
      resume = data.token
    }
    if (data.type === 'pong' && data.stamp === opened) latency = performance.now() - opened
    if (data.type === 'state') {
      latest = data
      if (data.battle?.ranks) {
        binary++
        frames.set(data.battle.time, Bun.hash(data.battle.ranks))
        if (frames.size > 60) frames.delete(frames.keys().next().value!)
      }
    }
  }
  const wait = async (test: (s: Snapshot) => boolean, details: string, timeout = 12000) => {
    const until = Date.now() + timeout
    while (id === undefined || !latency || !latest || !test(latest)) {
      assert.ok(ws.readyState < 2 && Date.now() < until, url + ' WebSocket failed waiting for ' + details)
      await Bun.sleep(25)
    }
    return latest
  }
  const close = () => {
    if (ws.readyState < 2) ws.close(1000)
  }
  return {
    get id() {
      return id
    },
    get resume() {
      return resume
    },
    get frames() {
      return frames
    },
    get binary() {
      return binary
    },
    get ping() {
      return Math.round(latency)
    },
    send,
    wait,
    close,
  }
}

async function verify(id: Region | 'local', url: string, peer: string, count: number) {
  const health = await get<{ ok: boolean; region: string; release?: string; bun: string }>(url + '/health')
  assert.equal(health.ok, true)
  assert.equal(health.region, id)
  const label = id === 'local' ? new URL(url).host : id
  const version = health.release ? label + ' ' + health.release : label
  const status = () => get<LobbyStatus>(url + '/api/lobby')
  const before = await status()
  assert.equal(before.region, id)
  const many = await get<Directory>(url + '/api/regions')
  assert.equal(many.region, id)
  assert.deepEqual(
    many.regions.map((r) => r.status?.region),
    targets.map((t) => t.id)
  )
  assert.deepEqual(
    many.regions.map((r) => r.url),
    targets.map((t) => (t.id === 'local' ? '' : t.url))
  )
  const clients: ReturnType<typeof connect>[] = []
  const open = (spectator: boolean, token = '') => {
    const c = connect(url, spectator, token)
    clients.push(c)
    return c
  }
  try {
    if (mode !== '--battle') {
      const s = open(true)
      await s.wait(() => true, 'spectator seat and pong')
      assert.equal(s.id, null)
      assert.equal(s.resume, '')
      console.log(version, 'HTTP directory OK, spectator WebSocket OK, ping', s.ping, 'ms')
      return
    }
    assert.ok(before.stage === 'waiting' && before.players === 0, id + ' is busy')
    const players: ReturnType<typeof connect>[] = []
    for (let i = 0; i < count; i++) {
      const c = open(false)
      const snap = await c.wait(() => true, 'join ' + i)
      assert.equal(c.id, i)
      assert.equal(snap.stage, 'lobby')
      assert.equal(snap.players.length, i + 1)
      players.push(c)
    }
    const [first, second] = players
    await first.wait((s) => s.countdown !== null && s.players.length === count, 'countdown')
    const waiting = await status()
    assert.equal(waiting.stage, 'countdown')
    assert.equal(waiting.waiting, count)
    console.log(label, count, 'commanders, ping', first.ping, 'ms')
    first.send({ type: 'start' })
    const start = await first.wait((s) => s.stage === 'battle', 'start')
    assert.equal(start.players.length, count)
    assert.ok(start.battle!.opening)
    const spectator = open(true)
    const seen = await spectator.wait((s) => s.stage === 'battle', 'live spectator')
    assert.equal(spectator.id, null)
    assert.equal(spectator.resume, '')
    assert.equal(seen.battle!.serial, start.battle!.serial)
    assert.equal(seen.battle!.ranks!.length, count * ARMY_SIZE * STRIDE)
    // A regional lobby also has to be visible through a different service.
    let remote: LobbyStatus | null | undefined
    for (let i = 0; i < 5; i++) {
      const directory = await get<Directory>(peer + '/api/regions?region=' + id)
      assert.equal(directory.regions.length, 1)
      assert.equal(directory.regions[0].id, id)
      remote = directory.regions[0].status
      if (remote?.stage === 'battle' && remote.spectators === 1) break
      await Bun.sleep(1300)
    }
    assert.equal(remote?.stage, 'battle')
    assert.equal(remote.players, count)
    assert.equal(remote.waiting, 0)
    assert.equal(remote.spectators, 1)
    const initial = await first.wait(
      (s) => s.battle?.opening === false,
      'flyover',
      (openingSeconds(count) + 10) * 1000
    )
    spectator.send({ type: 'move', ids: [0], x: 12, z: 30 })
    const next = await first.wait((s) => s.battle!.time >= initial.battle!.time + 1, 'live frames')
    assert.equal(next.battle!.formations[0].goal, null)
    first.send({ type: 'move', ids: [0], x: -50, z: -22 })
    const moved = await first.wait((s) => s.battle!.formations[0].moving, 'movement')
    const tick = moved.battle!.time
    await Promise.all(
      [...players, spectator].map(async (c) => {
        const state = await c.wait((s) => s.battle!.time > tick, 'shared positions')
        assert.deepEqual(state.battle!.formations[0].goal, { x: -50, z: -22 })
        assert.ok(c.frames.has(tick))
        assert.equal(c.frames.get(tick), first.frames.get(tick))
      })
    )
    second.close()
    await first.wait((s) => !s.players[1].online, 'disconnect')
    const back = open(false, second.resume)
    await back.wait((s) => s.stage === 'battle' && s.players[1].online, 'rejoin')
    assert.equal(back.id, 1)
    for (const c of [back, ...players.slice(2)]) c.send({ type: 'resign' })
    const result = await spectator.wait((s) => s.stage === 'result', 'last army standing')
    assert.equal(result.battle?.winner, 0)
    first.send({ type: 'again' })
    await spectator.wait((s) => s.stage === 'lobby', 'reset')
    assert.equal(spectator.id, null)
    assert.equal((await status()).waiting, count)
    console.log(
      version,
      spectator.binary,
      'spectator frames, lobby status, orders, role checks, reconnect and rematch OK'
    )
  } finally {
    for (const c of clients) c.close()
  }
  for (let i = 0; i < 10; i++) {
    const s = await status()
    if (s.stage === 'waiting' && !s.players) return
    await Bun.sleep(400)
  }
  throw Error(id + ' did not return to empty')
}

const first = await get<Directory>(new URL('/api/regions', base).href)
// Standalone servers advertise an empty relative origin, including on Compute.
const standalone = first.region === 'local'
const targets = standalone
  ? [{ id: 'local' as const, url: new URL(base).origin }]
  : origins(first.region, JSON.stringify(Object.fromEntries(first.regions.map((r) => [r.id, r.url]))))
if (!standalone) {
  assert.deepEqual(
    targets.map((t) => t.id),
    regionIds
  )
}
const runs = await Promise.allSettled(
  targets.map(({ id, url }, i) => verify(id, url, targets[(i + 1) % targets.length].url, 2 + (i % 4)))
)
for (const [index, r] of runs.entries())
  if (r.status === 'rejected') {
    console.error(targets[index].id, r.reason)
    process.exitCode = 1
  }
if (!process.exitCode)
  console.log(standalone ? 'Standalone game passed.' : `All ${targets.length} regions passed.`)
