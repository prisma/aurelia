import { expect, test } from 'bun:test'
import { ARMY_SIZE, openingSeconds } from '../src/game/shared'
import { packet as decode, STRIDE } from '../src/game/frames'
import type { Action, Snapshot } from '../src/game/shared'
import { once } from 'node:events'

class Client {
  ws: WebSocket
  id: number | null = null
  resume = ''
  latest?: Snapshot
  positions = new Map<number, string>()
  constructor(base: string, token = '', watch = false) {
    const ws = (this.ws = new WebSocket(base.replace(/^http/, 'ws') + '/ws'))
    ws.binaryType = 'arraybuffer'
    ws.onopen = () =>
      ws.send(JSON.stringify({ type: 'hello', token, ranks: 1, role: watch ? 'spectator' : 'player' }))
    ws.onmessage = (e) => {
      const packet = decode(e.data)
      if (packet.type === 'seat') {
        this.id = packet.id
        this.resume = packet.token
      }
      if (packet.type === 'state') {
        this.latest = packet
        if (packet.battle) {
          const { time, formations, ranks } = packet.battle
          this.positions.set(time, JSON.stringify(formations) + Buffer.from(ranks!).toString('base64'))
          this.positions.delete(time - 10)
        }
      }
    }
  }
  send(o: Action) {
    this.ws.send(JSON.stringify(o))
  }
  async until(condition: (snap: Snapshot) => boolean) {
    const start = performance.now()
    while (!this.latest || !condition(this.latest)) {
      if (performance.now() - start > 3000)
        throw new Error('Timed out waiting for socket state, last stage ' + this.latest?.stage)
      await Bun.sleep(5)
    }
    return this.latest
  }
  async close() {
    if (this.ws.readyState < 2) {
      const closed = once(this.ws, 'close')
      this.ws.close()
      await closed
    }
  }
}
test('real Bun sockets share one world through orders, disconnect, spectator, result and rematch', async () => {
  const previous = process.env.PORT
  process.env.PORT = '0'
  const { server } = await import('../src/server')
  if (previous === undefined) delete process.env.PORT
  else process.env.PORT = previous
  const base = 'http://127.0.0.1:' + server.port
  const clients: Client[] = []
  function connect(token?: string, watch = false) {
    const c = new Client(base, token, watch)
    clients.push(c)
    return c
  }
  try {
    expect((await fetch(base + '/health')).ok).toBe(true)
    for (const route of ['/regions', '/play', '/watch']) {
      const res = await fetch(base + route)
      expect(res.headers.get('content-type')).toContain('text/html')
      expect(await res.text()).toContain('Return to command <kbd>F</kbd>')
    }
    const lobby = async () =>
      (await (await fetch(base + '/api/lobby')).json()) as import('../src/game/regions').LobbyStatus
    expect((await lobby()).waiting).toBe(0)
    const summary = await fetch(base + '/api/regions?region=local')
    expect(summary.headers.get('cache-control')).toBe('no-store')
    expect(await summary.json()).toEqual({
      region: 'local',
      regions: [{ id: 'local', url: '', status: await lobby() }],
    })
    expect((await fetch(base + '/api/regions?region=unknown')).status).toBe(404)
    expect((await fetch(base + '/game.js')).headers.get('content-type')).toContain('javascript')
    for (const path of [
      'audio/blade.wav',
      'audio/bow.wav',
      'audio/shield.wav',
      'audio/flight.wav',
      'audio/canter.wav',
      'art/armament.webp',
      'art/materials.webp',
    ]) {
      const asset = await fetch(base + '/' + path)
      expect(asset.ok).toBe(true)
      const data = await asset.arrayBuffer()
      const format = new TextDecoder().decode(data.slice(8, 12))
      expect(format).toBe(path.endsWith('wav') ? 'WAVE' : 'WEBP')
    }
    for (const name of [
      'overture',
      'vanguard',
      'prologue',
      'vale',
      'advance',
      'bronze',
      'embers',
      'river',
      'drums',
      'victory',
      'defeat',
      'whinny',
      'gallop',
      'shout',
      'charge',
      'steel',
      'iron',
      'draw',
      'shafts',
      'loose',
      'arrows',
      'march',
      'impact',
      'struggle',
      'command',
      'triumph',
      'effort0',
      'effort1',
      'effort2',
      'effort3',
    ]) {
      const res = await fetch(base + '/audio/' + name + '.mp3')
      expect(res.headers.get('content-type')).toContain('audio/mpeg')
      const audio = await res.arrayBuffer()
      expect(audio.byteLength).toBeGreaterThan(10000)
      expect(new TextDecoder().decode(audio.slice(0, 3))).toBe('ID3')
    }
    for (let i = 0; i < 5; i++) {
      const c = connect()
      await c.until((s) => s.players.length === i + 1)
      expect(c.id).toBe(i)
    }
    const [first, second] = clients
    expect(await lobby()).toMatchObject({ stage: 'countdown', waiting: 5, players: 5 })
    const spectator = connect()
    await spectator.until((s) => s.stage === 'lobby')
    expect(spectator.id).toBeNull()
    first.send({ type: 'start' })
    await Promise.all(clients.map((c) => c.until((s) => s.stage === 'battle')))
    const viewer = connect(first.resume, true)
    await viewer.until((s) => s.stage === 'battle')
    expect(viewer.id).toBeNull()
    expect(viewer.resume).toBe('')
    expect(await lobby()).toMatchObject({ stage: 'battle', players: 5, waiting: 0, spectators: 2 })
    const opening = first.latest!.battle!
    expect(opening.opening).toBe(true)
    expect(opening.ranks).toHaveLength(5 * ARMY_SIZE * STRIDE)
    first.send({ type: 'engage', ids: [0, 1, 2, 3, 4] })
    first.send({ type: 'resign' })
    const duration = openingSeconds(5)
    await Bun.sleep((duration - 0.8) * 1000)
    expect(first.latest?.battle?.opening).toBe(true)
    first.send({ type: 'engage', ids: [0] })
    const ready = await first.until((s) => !s.battle?.opening)
    expect(ready.battle!.time).toBeGreaterThanOrEqual(duration)
    expect(ready.battle!.ranks!.every((v, i) => v === opening.ranks![i])).toBe(true)
    expect(ready.battle!.formations.every((f) => !f.target && !f.moving)).toBe(true)
    // Only the seat owning formation 0 may move it. Invalid commands cannot corrupt state.
    second.send({ type: 'move', ids: [0], x: 44, z: 88 })
    spectator.send({ type: 'move', ids: [0], x: 44, z: 88 })
    viewer.send({ type: 'move', ids: [0], x: 11, z: 55 })
    first.ws.send('invalid')
    first.ws.send(JSON.stringify({ type: 'move', ids: [0], x: 'x', z: 99 }))
    const initial = await second.until((s) => s.battle!.time >= duration + 0.4)
    expect(initial.battle!.formations[0].goal).toBeNull()
    expect(initial.players.every((p) => p.troops === ARMY_SIZE && !('score' in p))).toBe(true)
    expect('banners' in initial.battle!).toBe(false)
    first.send({ type: 'move', ids: [0], x: -50, z: -22 })
    await Promise.all(clients.map((c) => c.until((s) => s.battle!.formations[0].moving)))
    const tick = first.latest!.battle!.time
    await Promise.all(clients.map((c) => c.until((s) => s.battle!.time > tick)))
    expect(clients.every((c) => c.positions.get(tick) === first.positions.get(tick))).toBe(true)
    expect(first.latest!.battle!.formations[0].goal).toEqual({ x: -50, z: -22 })
    await second.close()
    await first.until((s) => !s.players[1].online)
    const back = connect(second.resume)
    await back.until((s) => s.stage === 'battle')
    expect(back.id).toBe(1)
    for (const c of [back, ...clients.slice(2, 5)]) c.send({ type: 'resign' })
    const final = await first.until((s) => s.stage === 'result')
    expect((await lobby()).stage).toBe('result')
    expect(final.battle!.winner).toBe(0)
    expect(final.players.map((p) => p.troops)).toEqual([ARMY_SIZE, 0, 0, 0, 0])
    expect(final.battle!.reason).toBe('Last army standing')
    first.send({ type: 'again' })
    await first.until((s) => s.stage === 'lobby')
    await viewer.until((s) => s.stage === 'lobby')
    expect(viewer.id).toBeNull()
    expect((await lobby()).waiting).toBe(5)
    expect(first.latest!.players).toHaveLength(5)
  } finally {
    await Promise.all(clients.map((c) => c.close()))
    await server.stop(true)
  }
}, 45000)
