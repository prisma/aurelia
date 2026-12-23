import { regionIds } from '../src/game/regions'

// Five isolated local processes exercise the same HTTP links and WebSocket
// origins as Compute. Only the loopback addresses differ.
const first = Number(process.env.PORT ?? 4010)
if (!Number.isInteger(first) || first < 1 || first + regionIds.length > 65536)
  throw Error('PORT must be the first of five valid consecutive ports')
const urls = Object.fromEntries(regionIds.map((id, i) => [id, 'http://127.0.0.1:' + (first + i)]))
const children = regionIds.map((id, i) =>
  Bun.spawn([process.execPath, 'src/server.ts'], {
    env: {
      PATH: process.env.PATH,
      AURELIA_HOST: '127.0.0.1',
      PORT: String(first + i),
      AURELIA_REGION: id,
      AURELIA_REGIONS: JSON.stringify(urls),
    },
    stdout: 'inherit',
    stderr: 'inherit',
  })
)
let stopping = false
function stop() {
  if (stopping) return
  stopping = true
  for (const child of children) if (child.exitCode === null) child.kill()
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
console.log('Local regional lobby · ' + urls[regionIds[0]] + '/regions')
const code = await Promise.race(children.map((c) => c.exited))
if (!stopping && code) process.exitCode = code
stop()
await Promise.all(children.map((c) => c.exited))
