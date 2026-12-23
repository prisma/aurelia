import type { Exchange } from './contact'
import { clamp, type Formation, type Point } from '../game/shared'
import { Music, type Scene } from './music'

export type Effect = 'bow' | 'blade' | 'shield'
const synth = ['blade', 'bow', 'shield', 'flight', 'canter', 'splash'] as const
const samples = [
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
] as const
type Sample = (typeof synth)[number] | (typeof samples)[number]
const effort = ['effort0', 'effort1', 'effort2', 'effort3'] as const

export class Soundscape {
  private context?: AudioContext
  private master?: GainNode
  private music?: Music
  private scene?: Scene
  private elapsed = 0
  private samples = new Map<Sample, AudioBuffer>()
  private outgoingAt = -10
  private bowAt = -10
  private gallopAt = -10
  private splashAt = -10
  private rushAt = -10
  private flight = new Map<number, number>()
  private lastField = -1
  private incomingAt = -10
  private clashStarted = -10
  private muted = false
  private marchAt = -10
  private meleeAt = -10
  private yellAt = -10
  private horseAt = -10
  private gruntAt = -10
  private hornAt = -10
  private answeredAt = -10
  private metal = 0
  private effortIndex = 0
  enabled = false
  get invite() {
    return !this.muted && !this.enabled && !!globalThis.AudioContext
  }
  constructor() {
    try {
      this.muted = localStorage.getItem('aurelia-muted') === '1'
    } catch {}
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.context?.suspend().catch(() => {})
      else if (this.enabled) this.context?.resume().catch(() => {})
    })
  }
  unlock() {
    if (!this.muted && !this.enabled) this.enable(true)
    return this.enabled
  }
  toggle() {
    this.muted = this.enabled
    try {
      localStorage.setItem('aurelia-muted', this.muted ? '1' : '0')
    } catch {}
    this.enable(!this.muted)
    return this.enabled
  }
  private enable(on: boolean) {
    if (!globalThis.AudioContext) return
    if (!this.context) {
      const c = (this.context = new AudioContext())
      const master = (this.master = c.createGain())
      master.gain.value = 0
      const dynamics = c.createDynamicsCompressor()
      dynamics.threshold.value = -6
      dynamics.ratio.value = 5
      dynamics.knee.value = 4
      dynamics.attack.value = 0.003
      dynamics.release.value = 0.19
      // The compressor has make-up gain. Round off coincident hoof and shield
      // transients at the output, leaving quiet passages completely linear.
      const limit = c.createWaveShaper()
      const curve = new Float32Array(2049)
      for (let i = 0; i < curve.length; i++) {
        const x = i / 1024 - 1
        curve[i] =
          Math.abs(x) <= 0.68 ? x : Math.sign(x) * (0.68 + 0.245 * Math.tanh((Math.abs(x) - 0.68) / 0.245))
      }
      limit.curve = curve
      master.connect(dynamics).connect(limit).connect(c.destination)
      this.music = new Music(c, master)
      if (this.scene) this.music.sync(this.scene, this.elapsed)
      const load = (key: Sample, ext: string) => {
        fetch('/audio/' + key + ext)
          .then((r) => {
            if (!r.ok) throw Error(key)
            return r.arrayBuffer()
          })
          .then((bytes) => c.decodeAudioData(bytes))
          .then((buffer) => this.samples.set(key, buffer))
          .catch(() => {
            /* Keep the other layers audible if a recording cannot be decoded. */
          })
      }
      for (const key of synth) load(key, '.wav')
      for (const key of samples) load(key, '.mp3')
    }
    this.enabled = on
    if (on) this.context.resume().catch(() => {})
    this.master!.gain.setTargetAtTime(on ? 0.78 : 0, this.context.currentTime, 0.024)
  }
  sync(scene: Scene, elapsed = 0) {
    this.elapsed = elapsed
    if (this.scene !== scene) {
      this.scene = scene
      this.flight.clear()
      this.lastField = -1
      this.yellAt = this.horseAt = -20
      this.splashAt = this.meleeAt = this.marchAt = this.rushAt = this.gallopAt = this.gruntAt = -10
    }
    if (this.enabled && !document.hidden) this.music?.sync(scene, elapsed)
  }
  private effect(key: Sample, at: number, volume: number, pan = 0, pitch = 1) {
    const c = this.context!,
      buffer = this.samples.get(key)
    if (!buffer) return false
    const source = c.createBufferSource(),
      env = c.createGain(),
      stereo = c.createStereoPanner()
    source.buffer = buffer
    source.playbackRate.value = pitch * (0.963 + Math.random() * 0.074)
    stereo.pan.value = pan
    env.gain.value = volume
    source.connect(env).connect(stereo).connect(this.master!)
    source.start(at)
    return true
  }
  // World sounds use the real camera right vector, including while orbiting a moving cohort.
  // Restrict each category to the closest audible group regardless of army size.
  field(units: Formation[], eye: Point, time: number, rightX = 1, rightZ = 0, wading?: Uint16Array) {
    if (
      !this.enabled ||
      this.scene !== 'battle' ||
      document.hidden ||
      (time - this.lastField < 0.06 && time >= this.lastField)
    )
      return
    if (time < this.lastField) this.flight.clear()
    this.lastField = time
    const now = this.context!.currentTime
    let horse = 0,
      hoofPan = 0,
      foot = 0,
      footPan = 0,
      combat = 0,
      side = 0,
      hurt = 0,
      charging = false
    let spray = 0,
      sprayPan = 0,
      riders = false
    const pan = (dx: number, dz: number) =>
      clamp((dx * rightX + dz * rightZ) / Math.max(19, Math.hypot(dx, dz)), -0.8, 0.8)
    for (const f of units) {
      if (!f.hp) continue
      const dx = f.x - eye.x,
        dz = f.z - eye.z
      const d = Math.hypot(dx, dz)
      const level = Math.sqrt(f.hp / 100) / (1 + (d / 54) ** 2)
      // Use the previous frame's individual footfalls, including the moment
      // the first rank enters the water while the column is still on land.
      const wet = wading?.[f.id] ?? 0
      if (wet && d < 110) {
        const volume = Math.sqrt(Math.min(1, wet / 36)) / (1 + (d / 39) ** 2)
        if (volume > spray) {
          spray = volume
          sprayPan = pan(dx, dz)
          riders = f.kind === 4
        }
      }
      if (f.moving && f.kind === 4 && level > horse) {
        horse = level
        hoofPan = pan(dx, dz)
        charging = f.phase === 'charge'
      }
      if (f.moving && f.kind !== 4 && level > foot) {
        foot = level
        footPan = pan(dx, dz)
      }
      if (f.fighting !== null || time - (f.hitAt ?? -10) < 1.48) {
        hurt++
        if (f.phase !== 'volley' && level > combat) {
          combat = level
          side = pan(dx, dz)
        }
      }
      if (!f.flight || f.aim === undefined || f.volleyAt === undefined || this.flight.get(f.id) === f.volleyAt)
        continue
      const u = (time - f.volleyAt) / f.flight
      if (u < 0.1 || u > 0.94) continue
      const target = units[f.aim]
      const x = f.x + (target.x - f.x) * u - eye.x,
        z = f.z + (target.z - f.z) * u - eye.z
      const dist = Math.hypot(x, z)
      if (dist > 59 || time - this.rushAt < 0.58) continue
      this.rushAt = time
      this.flight.set(f.id, f.volleyAt)
      const gain = (1 - dist / 70) * Math.sqrt(f.hp / 100)
      const where = pan(x, z)
      this.effect('arrows', now, 0.5 * gain, where)
      this.effect('flight', now + 0.03, 0.19 * gain, where)
    }
    this.music?.intensity(hurt > 0, Math.min(1, hurt / 7))
    if (spray > 0.045 && time - this.splashAt > (riders ? 0.34 : 0.48)) {
      this.effect('splash', now, spray * (riders ? 0.315 : 0.24), sprayPan, 0.88 + Math.random() * 0.23)
      this.splashAt = time + Math.random() * 0.054
    }
    if (horse > 0.045 && time - this.gallopAt > 1.93) {
      this.effect('gallop', now, horse * (charging ? 0.51 : 0.405), hoofPan, charging ? 1.06 : 0.97)
      this.effect('canter', now, horse * 0.145, hoofPan)
      this.gallopAt = time
    }
    if (horse > 0.24 && time - this.horseAt > 16 && (charging || time - this.horseAt > 32)) {
      this.effect('whinny', now + 0.17, horse * 0.64, hoofPan, 0.939)
      this.horseAt = time
    }
    if (foot > 0.055 && time - this.marchAt > 2.07) {
      this.effect('march', now, foot * 0.31, footPan)
      this.marchAt = time
    }
    if (combat > 0.04 && time - this.meleeAt > 2.15) {
      this.effect('struggle', now, combat * 0.45, side, 0.9 + Math.random() * 0.14)
      this.meleeAt = time + Math.random() * 0.34
    }
    if (combat > 0.22 && time - this.gruntAt > 1.49) {
      this.effect(effort[this.effortIndex++ % effort.length], now + 0.095, combat * 0.47, side)
      this.gruntAt = time + Math.random() * 1.5
    }
    if (combat > 0.16 && time - this.yellAt > 14) {
      this.effect(Math.random() < 0.5 ? 'shout' : 'charge', now + 0.04, 0.52 * combat, side)
      this.yellAt = time + Math.random() * 6.2
    }
  }

  private accent(key: Effect, t: number, level: number) {
    // Short synthesized transients under the recordings retain a recognizable attack
    // and a lower paired incoming hit on laptop speakers.
    if (key === 'blade') {
      this.effect('blade', t, 0.38 * level, -0.21)
      this.effect(++this.metal % 2 ? 'steel' : 'iron', t, 0.67 * level, -0.23, 0.91 + Math.random() * 0.18)
    } else if (key === 'shield') {
      this.effect('shield', t, 0.53 * level, 0.22, 0.91)
      this.effect('impact', t, 0.68 * level, 0.19, 0.9 + Math.random() * 0.14)
    } else {
      this.effect('bow', t, 0.46 * level, -0.12)
      this.effect('loose', t, 0.67 * level, -0.15)
    }
  }
  preview(key: Effect) {
    if (this.enabled) this.accent(key, this.context!.currentTime, 1.07)
  }
  strikes({ incoming, outgoing }: Exchange) {
    if (!this.enabled || this.scene !== 'battle' || document.hidden) return
    const t = this.context!.currentTime
    // Cluster volleys from several cohorts into one cue per side. The first exchange cuts through the music.
    if (!incoming.length && !outgoing.length) return
    if (t - Math.max(this.outgoingAt, this.incomingAt, this.bowAt) > 4.5) this.clashStarted = t
    const sustained = t - this.clashStarted > 12
    const gap = sustained ? 1.72 : 1.11
    const level = () => (sustained ? 0.46 : 0.69) + Math.random() * 0.155
    if (outgoing.some((hit) => hit.arrow) && t - this.bowAt > 2.2) {
      this.accent('bow', t, t - this.bowAt > 5 ? 1.02 : 0.74)
      this.bowAt = t
    }
    if (outgoing.some((hit) => !hit.arrow) && t - this.outgoingAt > gap) {
      const at = Math.max(t, this.incomingAt + 0.365, this.bowAt + 0.185)
      this.accent('blade', at, t - this.outgoingAt > 4.5 ? 1.16 : level())
      this.outgoingAt = at
    }
    if (incoming.length && t - this.incomingAt > gap) {
      const at = Math.max(t, this.outgoingAt + 0.414, this.bowAt + 0.34)
      this.accent('shield', at, t - this.incomingAt > 4.5 ? 1.13 : level())
      this.incomingAt = at
    }
  }
  cue(kind = 'select') {
    if (!this.enabled || document.hidden) return
    const t = this.context!.currentTime
    if (kind === 'attack' || kind === 'engage' || kind === 'rally' || kind === 'start') {
      const rally = kind === 'rally' || kind === 'start'
      // Engage is often issued on the very first frame after the flyover.
      // Let the soldiers answer the signal instead of doubling the brass.
      if (t - this.hornAt > 1.55 && this.effect(rally ? 'triumph' : 'command', t, rally ? 0.76 : 0.64))
        this.hornAt = t
      if ((kind === 'rally' || kind === 'engage') && t - this.answeredAt > 2.4) {
        this.effect('charge', t + 0.42, kind === 'rally' ? 0.78 : 0.52)
        this.answeredAt = t
        this.yellAt = this.lastField
      }
    } else if (kind === 'brace' || kind === 'stop') {
      this.effect(kind === 'brace' ? 'shafts' : 'iron', t, 0.46, 0, 0.8)
    } else if (kind === 'march') {
      this.effect('draw', t, 0.42)
    } else {
      this.effect('canter', t, 0.23, 0, 1.38)
    }
  }
}
