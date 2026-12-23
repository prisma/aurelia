import { expect, test } from 'bun:test'
import { directory, lobby, origins } from '../src/directory'
import { Room, type Peer } from '../src/game/room'
import { regionIds } from '../src/game/regions'
import { OPENING } from '../src/game/shared'

function connect(r: Room, watch = false, token = '', now = 0) {
  const peer: Peer = { id: null, token: '', send() {} }
  r.join(peer, token, now, watch)
  return peer
}

test('the directory counts human players separately from computers and observers', () => {
  const r = new Room()
  const status = (now = 0) => lobby(r, 'us-east-1', now)
  expect(status()).toEqual({
    region: 'us-east-1',
    stage: 'waiting',
    waiting: 0,
    capacity: 5,
    players: 0,
    computers: 0,
    spectators: 0,
    elapsed: null,
    countdown: null,
  })
  const watch = connect(r, true)
  const a = connect(r)
  expect(a.id).toBe(0)
  expect(status().waiting).toBe(1)
  r.action(watch, { type: 'computer' }, 0)
  expect(status().players).toBe(1)
  r.action(a, { type: 'computer' }, 0)
  expect(status(1200)).toMatchObject({
    waiting: 1,
    players: 2,
    computers: 1,
    countdown: 59,
    stage: 'countdown',
  })
  r.action(watch, { type: 'start' }, 1300)
  expect(r.battle).toBeNull()
  r.action(a, { type: 'start' }, 2000)
  r.update(4400)
  expect(status(4400)).toMatchObject({
    waiting: 0,
    stage: 'battle',
    players: 2,
    spectators: 1,
    elapsed: 2,
    countdown: null,
  })
  expect(JSON.stringify(status(4400))).not.toContain(a.token)
  r.leave(a, 5200)
  r.update(50200)
  expect(status(50200)).toMatchObject({ stage: 'waiting', waiting: 0, players: 0 })
  expect(watch.id).toBeNull()
})

test('watch links ignore saved seats, receive the live battle, never command or queue for a rematch', () => {
  const r = new Room()
  const a = connect(r),
    b = connect(r)
  r.action(a, { type: 'start' }, 0)
  const now = OPENING * 1000
  r.update(now)
  r.leave(b, now + 1)
  const w = connect(r, true, b.token, now + 2)
  expect(w.id).toBeNull()
  expect(w.token).toBe('')
  expect(r.players[1].online).toBe(false)
  const restored = connect(r, false, b.token, now + 3)
  expect(restored.id).toBe(1)
  const late = connect(r, false, '', now + 4)
  expect(late.id).toBeNull()
  expect(lobby(r, 'us-east-1', now + 5).spectators).toBe(2)
  r.action(w, { type: 'move', ids: [0, 5], x: 75, z: 75 }, now + 6)
  r.action(w, { type: 'resign' }, now + 7)
  expect(r.battle!.formations.every((f) => !f.goal)).toBe(true)
  expect(r.battle!.winner).toBeNull()
  r.action(restored, { type: 'resign' }, now + 8)
  r.action(w, { type: 'again' }, now + 9)
  expect(lobby(r, 'us-east-1', now + 9).stage).toBe('result')
  r.action(a, { type: 'again' }, now + 10)
  expect(r.players).toHaveLength(2)
  expect(w.id).toBeNull()
  expect(late.id).toBeNull()
  r.leave(restored, now + 11)
  expect(r.players).toHaveLength(1)
})

test('only explicitly configured regions and distinct, complete origins are accepted', () => {
  expect(regionIds).toEqual(['us-east-1', 'us-west-1', 'eu-central-1', 'ap-northeast-1', 'ap-southeast-1'])
  const east = 'https://east.example'
  const two = JSON.stringify({ 'us-east-1': east, 'us-west-1': 'https://west.example' })
  expect(origins('us-west-1', two).map((r) => r.id)).toEqual(regionIds.slice(0, 2))
  expect(() => origins('eu-central-1', two)).toThrow()
  for (const invalid of [
    east,
    'http://west.example',
    'https://west.example/path',
    'ftp://west.example',
    'https://west.example?test',
  ]) {
    expect(() => origins('us-east-1', JSON.stringify({ 'us-east-1': east, 'us-west-1': invalid }))).toThrow()
  }
})

test('the directory coalesces HTTP reads, checks identity and isolates unhealthy peers', async () => {
  const local = new Room(),
    west = new Room()
  connect(west)
  let hits = 0
  const serve = (fn: () => Response) =>
    Bun.serve({
      port: 0,
      hostname: '127.0.0.1',
      fetch(req) {
        if (new URL(req.url).pathname !== '/api/lobby') return new Response(null, { status: 404 })
        return fn()
      },
    })
  const other = serve(() => {
    hits++
    return Response.json({ ...lobby(west, 'us-west-1', 0), token: 'excluded' })
  })
  const unavailable = serve(() => new Response(null, { status: 503 }))
  const wrong = serve(() => Response.json(lobby(west, 'us-west-1', 0)))
  const redirected = serve(() => Response.redirect(other.url.origin + '/api/lobby'))
  try {
    const config = JSON.stringify({
      'us-east-1': 'https://east.example',
      'us-west-1': other.url.origin,
      'eu-central-1': unavailable.url.origin,
      'ap-northeast-1': wrong.url.origin,
      'ap-southeast-1': redirected.url.origin,
    })
    const { read } = directory('us-east-1', config, () => lobby(local, 'us-east-1', 0))
    const [a, b] = await Promise.all([read(), read()])
    expect(a).toEqual(b)
    expect(hits).toBe(1)
    expect(a.regions.map((row) => row.status?.waiting ?? null)).toEqual([0, 1, null, null, null])
    expect((await read('us-west-1')).regions).toEqual([a.regions[1]])
    expect((await read('unknown')).regions).toEqual([])
    expect(JSON.stringify(a)).not.toContain('excluded')
    connect(local)
    expect((await read()).regions[0].status?.waiting).toBe(1)
    expect(hits).toBe(1)
  } finally {
    await Promise.all([other, wrong, unavailable, redirected].map((s) => s.stop(true)))
  }
})

test('a transient service failure is retried once for all pending directory requests', async () => {
  let hits = 0
  const peer = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    fetch() {
      if (++hits === 1) return new Response(null, { status: 503 })
      return Response.json(lobby(new Room(), 'us-west-1', 0))
    },
  })
  try {
    const config = JSON.stringify({ 'us-east-1': 'https://east.example', 'us-west-1': peer.url.origin })
    const { read } = directory('us-east-1', config, () => lobby(new Room(), 'us-east-1', 0))
    const results = await Promise.all(Array.from({ length: 10 }, () => read()))
    expect(results.every((data) => data.regions[1].status?.stage === 'waiting')).toBe(true)
    expect(hits).toBe(2)
  } finally {
    await peer.stop(true)
  }
})
