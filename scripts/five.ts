import { packet } from '../src/game/frames'
import { CAPACITY } from '../src/game/shared'

// Dedicated local game. The normal server, renderer and wire format are
// unchanged. Only the other commanders' inputs come from this script.
process.env.PORT = '0'
process.env.AURELIA_HOST = '127.0.0.1'
const { server, room } = await import('../src/server')
console.log('Open the URL above in one browser. Four commanders will join your lobby.')
console.log('Choose Start now, then press G when the flyover finishes. N shows frame times.')
console.log('The test stops 30 seconds after the last browser disconnects.')

function commander() {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`)
  ws.binaryType = 'arraybuffer'
  let seat: number | null = null
  let engaged: number | undefined
  ws.onopen = () => ws.send(JSON.stringify({ type: 'hello', ranks: 1 }))
  ws.onmessage = (e) => {
    const message = packet(e.data)
    if (message.type === 'seat') seat = message.id
    if (seat === null || message.type !== 'state' || message.stage !== 'battle') return
    const battle = message.battle
    if (!battle || battle.opening || battle.serial === engaged) return
    const ids = battle.formations.filter((f) => f.owner === seat).map((f) => f.id)
    ws.send(JSON.stringify({ type: 'engage', ids }))
    engaged = battle.serial
    console.log(`Commander ${seat + 1} engaged with ${ids.length} cohorts`)
  }
  ws.onclose = () => {
    console.error('A load client disconnected. Restart the local test for a full room.')
    process.exit(1)
  }
  return ws
}

// A socket can open while the browser is still building its map. Wait for
// its seat assignment so every run has the same view.
while (!room.players.length) await Bun.sleep(100)
const peers = Array.from({ length: CAPACITY - 1 }, commander)
function stop() {
  for (const ws of peers) {
    ws.onclose = null
    ws.close()
  }
  server.stop(true)
  process.exit()
}
process.on('SIGINT', stop)

// The four sockets would otherwise keep starting matches in an empty room.
let lastViewer = performance.now()
setInterval(() => {
  if (server.pendingWebSockets > peers.length) lastViewer = performance.now()
  else if (performance.now() - lastViewer >= 30_000) stop()
}, 1000)
