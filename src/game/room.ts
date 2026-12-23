import { advance, begin, end, issue, player, resign } from './simulation'
import { CAPACITY, COUNTDOWN, openingSeconds, TIME_LIMIT } from './shared'
import type { Action, Battle, Packet, Player, Snapshot } from './shared'
import { ranks } from './ranks'
import { frame } from './frames'

export interface Peer {
  send(message: string): void
  sendBattle?(message: Uint8Array): void
  id: number | null
  token: string
  spectator?: boolean
}
const STEP = 100
const RECONNECT = 10_000
const VACANT = 45_000
const RESULTS = 35_000

/** All time arguments in this class are monotonic milliseconds from the server. */
export class Room {
  peers = new Set<Peer>()
  players: Player[] = []
  private seats = new Map<string, Player>()
  private offline = new Map<number, number>()
  private serial = 0
  private countdownAt: number | null = null
  private started = 0
  private tickAt = 0
  private emptyAt: number | null = null
  private resultsAt: number | null = null
  private nextLobbyUpdate = 0
  battle: Battle | null = null

  join(c: Peer, token: unknown, now: number, watch = false) {
    if (this.peers.has(c)) return
    this.peers.add(c)
    const previous = !watch && typeof token === 'string' ? this.seats.get(token) : null
    if (previous && !previous.online && !previous.resigned && typeof token === 'string') {
      previous.online = true
      this.offline.delete(previous.id)
      c.token = token
      c.id = previous.id
      this.seat(c)
    } else if (watch || this.battle) {
      // A watch link never claims a saved seat or queues for a rematch. A stale
      // join link racing the start of a battle is also safe to open.
      c.spectator = true
      c.token = ''
      c.id = null
      this.seat(c)
    } else {
      c.token = crypto.randomUUID()
      c.id = null
      this.fill()
      if (c.id === null) this.seat(c)
    }
    this.refresh(now)
  }
  leave(c: Peer, now: number) {
    if (!this.peers.delete(c)) return
    const p = this.seats.get(c.token)
    if (p) {
      p.online = false
      this.offline.set(p.id, now)
      if (!this.battle) {
        this.players = this.players.filter((v) => v !== p)
        this.seats.delete(c.token)
        this.offline.delete(p.id)
        if (!this.players.some((p) => !p.bot)) this.players = []
        this.fill()
      }
    }
    this.refresh(now)
  }
  private seat(c: Peer) {
    c.send(JSON.stringify({ type: 'seat', id: c.id, token: c.token } satisfies Packet))
  }
  private fill() {
    if (this.battle) return
    for (const c of this.peers) {
      if (c.spectator || c.id !== null) continue
      if (this.players.length >= CAPACITY) this.players = this.players.filter((p) => !p.bot)
      if (this.players.length >= CAPACITY) break
      let id = 0
      while (this.players.some((p) => p.id === id)) id++
      const p = player(id)
      this.players.push(p)
      this.seats.set(c.token, p)
      c.id = id
      this.seat(c)
    }
  }
  private start(now: number) {
    this.battle = begin(this.players, ++this.serial)
    this.battle.opening = true
    this.started = this.tickAt = now
    this.countdownAt = null
  }
  private reset() {
    this.battle = null
    this.resultsAt = this.emptyAt = this.countdownAt = null
    this.players = []
    this.seats.clear()
    this.offline.clear()
    for (const peer of this.peers) peer.id = null
    this.fill()
    for (const peer of this.peers) if (peer.id === null) this.seat(peer)
  }
  action(c: Peer, message: Action, now: number) {
    if (c.spectator || !this.peers.has(c) || !message || typeof message !== 'object') return
    const p = this.seats.get(c.token)
    if (!p) return
    if (this.battle && this.battle.winner !== null) {
      if (message.type === 'again') {
        this.reset()
        this.refresh(now)
      }
      return
    }
    if (this.battle) {
      if (this.battle.opening) return
      if (message.type === 'resign') {
        resign(this.battle, p)
        this.refresh(now)
      } else if ('ids' in message) issue(this.battle, p, message)
      return
    }
    if (message.type === 'computer' && this.players.length === 1) {
      this.players.push(player(p.id === 0 ? 1 : 0, true))
    } else if (message.type === 'start' && this.countdownAt !== null && this.players.length >= 2) {
      this.start(now)
    } else return
    this.refresh(now)
  }

  update(now: number) {
    if (!this.battle) {
      if (!this.peers.size) return
      if (this.countdownAt !== null && now >= this.countdownAt) this.start(now)
      else if (now < this.nextLobbyUpdate) return
    } else if (this.resultsAt !== null) {
      if (!this.peers.size || now - this.resultsAt >= RESULTS) this.reset()
      else if (now < this.nextLobbyUpdate) return
    } else if (this.emptyAt !== null && now - this.emptyAt >= VACANT) {
      this.reset()
    } else if (now - this.started >= TIME_LIMIT * 1000) {
      this.battle.time = TIME_LIMIT
      this.battle.opening = false
      end(this.battle)
    } else if (this.battle.opening) {
      if (now - this.tickAt < STEP) return
      const duration = openingSeconds(this.battle.players.length) * 1000
      const elapsed = Math.min(duration, Math.floor((now - this.started) / STEP) * STEP)
      this.tickAt = this.started + elapsed
      this.battle.time = elapsed / 1000
      this.battle.opening = elapsed < duration
    } else {
      const extra = new Set<number>()
      for (const [id, at] of this.offline) if (now - at > RECONNECT) extra.add(id)
      if (now - this.tickAt < STEP) return
      // Cap catch-up work after a suspended process. The independent wall deadline still applies.
      this.tickAt = Math.max(this.tickAt, now - 2000)
      while (this.tickAt + STEP <= now) {
        advance(this.battle, STEP / 1000, extra)
        this.tickAt += STEP
      }
      if (this.battle.winner === null) this.battle.time = (this.tickAt - this.started) / 1000
    }
    this.refresh(now)
  }
  snapshot(now: number): Snapshot {
    return {
      type: 'state',
      stage: !this.battle ? 'lobby' : this.battle.winner === null ? 'battle' : 'result',
      players: this.players,
      battle: this.battle,
      countdown: this.countdownAt === null ? null : Math.ceil(Math.max(0, this.countdownAt - now) / 1000),
    }
  }
  private refresh(now: number) {
    if (!this.battle) {
      this.countdownAt = this.players.length < 2 ? null : (this.countdownAt ?? now + COUNTDOWN * 1000)
    } else {
      if (this.battle.winner !== null) this.resultsAt ??= now
      if (this.players.some((p) => p.online && !p.resigned)) this.emptyAt = null
      else this.emptyAt ??= now
    }
    this.nextLobbyUpdate = now + (this.countdownAt === null ? 5000 : 1000)
    const field = this.battle ? ranks(this.battle) : null
    const state = JSON.stringify(this.snapshot(now), (_, v) =>
      typeof v === 'number' ? Math.round(v * 1000) / 1000 : v
    )
    let data: Uint8Array | undefined
    for (const c of this.peers) {
      if (field && this.battle && c.sendBattle) {
        data ??= frame(state, field.encode(this.battle.time))
        c.sendBattle(data)
      } else c.send(state)
    }
  }
}
