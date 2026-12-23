import type { Action, Snapshot } from '../game/shared'
import { packet } from '../game/frames'
export class Connection {
  socket?: WebSocket
  id: number | null = null
  online = false
  attempts = 0
  readonly traffic: { time: number; bytes: number; state: boolean }[] = []
  ping = 0
  private last = 0
  private key = 'aurelia-seat'
  private token = ''
  private paused = false
  spectator = false
  constructor(
    private receive: (state: Snapshot) => void,
    private status: () => void,
    mode: 'browse' | 'play' | 'watch'
  ) {
    if (mode === 'browse') return
    this.spectator = mode === 'watch'
    if (!this.spectator) {
      try {
        this.token = sessionStorage.getItem(this.key) ?? ''
      } catch {}
    }
    this.open()
    setInterval(() => {
      if (!this.online) return
      if (performance.now() - this.last > 16000) this.socket?.close()
      else this.measure()
    }, 4000)
    window.addEventListener('pageshow', (e) => {
      this.paused = false
      if (e.persisted) this.open()
    })
    window.addEventListener('pagehide', () => {
      this.paused = true
      this.socket?.close()
    })
  }
  private open() {
    if (this.paused || (this.socket && this.socket.readyState < 2)) return
    const socket = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws')
    this.socket = socket
    socket.binaryType = 'arraybuffer'
    socket.onopen = () => {
      const role = this.spectator ? { role: 'spectator' } : { token: this.token }
      socket.send(JSON.stringify({ type: 'hello', ...role, ranks: 1 }))
      this.measure()
    }
    socket.onmessage = (event) => {
      if (this.socket !== socket) return
      this.last = performance.now()
      const data = packet(event.data)
      this.traffic.push({
        time: this.last,
        bytes: event.data.byteLength ?? event.data.length,
        state: data.type === 'state',
      })
      while (this.traffic.length > 160 || this.traffic[0].time < this.last - 12000) this.traffic.shift()
      if (data.type === 'seat') {
        this.id = data.id
        if (data.id === null && !data.token) this.spectator = true
        if (!this.spectator && data.id !== null) {
          this.token = data.token
          try {
            sessionStorage.setItem(this.key, data.token)
          } catch {}
        }
        this.online = true
        this.attempts = 0
        this.status()
      }
      if (data.type === 'state') this.receive(data)
      if (data.type === 'pong') {
        this.ping = Math.max(1, Math.round(performance.now() - data.stamp))
        this.status()
      }
    }
    socket.onclose = () => {
      if (this.socket !== socket) return
      this.online = false
      this.status()
      setTimeout(() => this.open(), Math.min(500 * 2 ** this.attempts++, 6000))
    }
  }
  private measure() {
    this.socket?.send(JSON.stringify({ type: 'ping', stamp: performance.now() }))
  }
  send(message: Action) {
    if (!this.spectator && this.online && this.socket?.readyState === 1)
      this.socket.send(JSON.stringify(message))
  }
}
