import { Room, type Peer } from './game/room'
import { join } from 'node:path'
import { directory, lobby } from './directory'

type Session = Peer & { connected: boolean; budget: number; at: number }
const root = join(import.meta.dir, '..')
async function client() {
  // Compute receives a self-contained bundle. Local development rebuilds from source.
  const asset = Bun.file(join(root, 'public/game.js'))
  if (await asset.exists()) return asset
  const built = await Bun.build({
    entrypoints: [join(root, 'src/client/main.ts')],
    target: 'browser',
    minify: true,
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  if (!built.success) throw new AggregateError(built.logs, 'Client build failed')
  return built.outputs[0]
}
const script = await client()
const compressed = Bun.gzipSync(new Uint8Array(await script.arrayBuffer()))
export const room = new Room()
const now = () => performance.now()
const region = process.env.AURELIA_REGION ?? 'local'
const status = () => lobby(room, region, now())
const regions = directory(region, process.env.AURELIA_REGIONS, status)
const html = (await Bun.file(join(root, 'public/index.html')).text()).replace(
  'data-region=""',
  'data-region="' + region + '" data-regions="' + regions.ids.join(' ') + '"'
)
const noStore = { 'Cache-Control': 'no-store' }
const json = (value: unknown) => Response.json(value, { headers: noStore })
export const server = Bun.serve<Session>({
  hostname: process.env.AURELIA_HOST ?? '0.0.0.0',
  port: Number(process.env.PORT ?? 3000),
  fetch(req, s) {
    const url = new URL(req.url)
    if (url.pathname === '/ws') {
      const origin = req.headers.get('origin')
      if (origin && URL.parse(origin)?.host !== req.headers.get('host'))
        return new Response('Bad origin', { status: 403 })
      if (
        s.upgrade(req, {
          data: { id: null, token: '', connected: false, budget: 35, at: now(), send: () => {} },
        })
      )
        return
      return new Response('WebSocket required', { status: 426 })
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405 })
    const path = url.pathname
    if (path === '/health')
      return json({ ok: true, bun: Bun.version, region, release: process.env.AURELIA_RELEASE })
    if (path === '/api/lobby') return json(status())
    if (path === '/api/regions') {
      const id = url.searchParams.get('region')
      if (id !== null && !regions.ids.includes(id))
        return new Response('Unknown region', { status: 404, headers: noStore })
      return regions.read(id ?? undefined).then(json)
    }
    if (['/', '/index.html', '/regions', '/play', '/watch'].includes(path))
      return new Response(html, { headers: { ...noStore, 'Content-Type': 'text/html; charset=utf-8' } })
    if (path === '/game.js') {
      const gzip = req.headers.get('accept-encoding')?.includes('gzip')
      return new Response(gzip ? compressed : script, {
        headers: {
          'Content-Type': 'text/javascript',
          'Cache-Control': 'no-cache',
          Vary: 'Accept-Encoding',
          ...(gzip ? { 'Content-Encoding': 'gzip' } : {}),
        },
      })
    }
    if (
      /^\/(?:style\.css|icon\.svg|(?:fonts|art)\/[\w.-]+\.(?:woff2|webp|txt)|audio\/[\w-]+\.(?:wav|mp3))$/.test(
        path
      )
    ) {
      return new Response(Bun.file(join(root, 'public', path)), {
        headers: {
          'Cache-Control':
            path.startsWith('/art/') || path.startsWith('/fonts/') || path.startsWith('/audio/')
              ? 'public, max-age=86400'
              : 'no-cache',
        },
      })
    }
    return new Response('Not found', { status: 404 })
  },
  websocket: {
    perMessageDeflate: true,
    maxPayloadLength: 1024,
    backpressureLimit: 256 * 1024,
    closeOnBackpressureLimit: true,
    idleTimeout: 45,
    open(ws) {
      ws.data.send = (msg) => {
        if (ws.readyState === 1) ws.sendText(msg, msg.length > 1024)
      }
    },
    message(ws, raw) {
      if (typeof raw !== 'string') return
      const c = ws.data,
        time = now()
      c.budget = Math.min(35, c.budget + (time - c.at) * 0.02)
      c.at = time
      if (c.budget < 1) return
      c.budget--
      let data
      try {
        data = JSON.parse(raw)
      } catch {
        return
      }
      if (!data || typeof data !== 'object') return
      if (data.type === 'hello' && !c.connected) {
        c.connected = true
        if (data.ranks === 1)
          c.sendBattle = (data) => {
            if (ws.readyState === 1) ws.sendBinary(data, true)
          }
        room.join(c, data.token, time, data.role === 'spectator')
      } else if (data.type === 'ping' && Number.isFinite(data.stamp)) {
        c.send(JSON.stringify({ type: 'pong', stamp: data.stamp }))
      } else if (c.connected) room.action(c, data, time)
    },
    close(ws) {
      room.leave(ws.data, now())
    },
  },
})
const timer = setInterval(() => room.update(now()), 50)
timer.unref()
console.log(`Aurelia · Bun ${Bun.version} · http://localhost:${server.port}`)
