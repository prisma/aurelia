export type Scene = 'title' | 'lobby' | 'opening' | 'battle' | 'result' | 'victory' | 'defeat'
const cycle = ['advance', 'bronze', 'embers', 'river', 'advance', 'embers', 'bronze', 'river'] as const
type Track =
  (typeof cycle)[number] | 'prologue' | 'vale' | 'overture' | 'vanguard' | 'victory' | 'defeat' | 'drums'
type Voice = { name: Track; source: AudioBufferSourceNode; volume: GainNode; start: number }
const LENGTH = 32
const MELODY = 0.62
export function movement(elapsed: number) {
  const seconds = Math.max(0, elapsed)
  const index = Math.floor(seconds / LENGTH) % cycle.length
  return { track: cycle[index], offset: seconds % LENGTH, next: cycle[(index + 1) % cycle.length] }
}

// Film and flyover have their own synchronized stereo mixes. A reconnect or late
// unmute starts at the current shot. In combat, percussion and strings share a clock.
export class Music {
  private pending = new Set<Track>()
  private buffers = new Map<Track, AudioBuffer>()
  private retry = new Map<Track, number>()
  private melody: GainNode
  private line?: Voice
  private leadIn?: Voice
  private queued?: Voice
  private drums?: Voice
  private scene?: Scene
  private fighting = false
  private drumLevel = 0
  private lastUpdate = -1
  private checkAt = 0
  private origin = 0

  constructor(
    private c: AudioContext,
    private destination: AudioNode
  ) {
    this.melody = c.createGain()
    this.melody.connect(destination)
    this.load('overture')
  }

  private load(name: Track) {
    if (this.pending.has(name) || this.buffers.has(name) || this.c.currentTime < (this.retry.get(name) ?? 0))
      return
    this.pending.add(name)
    fetch('/audio/' + name + '.mp3')
      .then((r) => {
        if (!r.ok) throw Error(name)
        return r.arrayBuffer()
      })
      .then((bytes) => this.c.decodeAudioData(bytes))
      .then((buffer) => this.buffers.set(name, buffer))
      .catch(() => this.retry.set(name, this.c.currentTime + 10))
      .finally(() => {
        this.pending.delete(name)
        this.checkAt = 0
      })
  }
  // An origin in the future schedules the downbeat in the audio thread. For a
  // past origin skip the portion the player has already seen on screen.
  private begin(name: Track, origin: number, level: number, fade: number, loop = false): Voice | undefined {
    const buffer = this.buffers.get(name)
    const when = Math.max(this.c.currentTime, origin)
    const offset = when - origin
    if (!buffer || (!loop && offset >= buffer.duration)) return
    const source = this.c.createBufferSource(),
      volume = this.c.createGain()
    source.buffer = buffer
    source.loop = loop
    source.connect(volume).connect(name === 'drums' ? this.destination : this.melody)
    volume.gain.setValueAtTime(0, when)
    volume.gain.linearRampToValueAtTime(level, when + fade)
    source.start(when, offset % buffer.duration)
    return { name, source, volume, start: origin }
  }
  private fade(v: Voice | undefined, seconds: number) {
    if (!v) return
    const now = this.c.currentTime
    const param = v.volume.gain
    param.cancelScheduledValues(now)
    param.setTargetAtTime(0, now, seconds * 0.18)
    v.source.stop(now < v.start ? now : now + seconds)
  }
  intensity(engaged: boolean, pressure: number) {
    if (this.scene !== 'battle') return
    if (engaged !== this.fighting) {
      this.fighting = engaged
      this.melody.gain.setTargetAtTime(engaged ? 0.82 : 1, this.c.currentTime, 0.56)
    }
    const level = engaged ? 0.117 + 0.165 * pressure : 0
    if (Math.abs(this.drumLevel - level) > 0.03) {
      this.drumLevel = level
      this.drums?.volume.gain.setTargetAtTime(level, this.c.currentTime, engaged ? 0.45 : 1.65)
    }
  }
  // The soundtrack runs independently of the render rate. Correct large clock
  // jumps on resume, but don't restart a sustained note for network jitter.
  sync(scene: Scene, elapsed: number) {
    const now = this.c.currentTime
    const changed = scene !== this.scene
    if (!changed && now < this.checkAt && Math.abs(elapsed - this.lastUpdate) < 0.3) return
    this.lastUpdate = elapsed
    this.checkAt = now + 0.12
    const live = scene === 'battle'
    const film = scene === 'title' || scene === 'opening'
    const seek = (film || live) && Math.abs(now - this.origin - elapsed) > (film ? 0.16 : 0.35)
    if (changed || seek) {
      this.scene = scene
      this.origin = now - elapsed
      if (changed) {
        this.fighting = false
        this.drumLevel = 0
        this.melody.gain.setTargetAtTime(1, now, 0.12)
      }
      this.fade(this.drums, changed ? 0.58 : 0.15)
      this.fade(this.leadIn, 0.12)
      this.fade(this.queued, 0.08)
      this.fade(this.line, this.line?.name === 'overture' && !film ? 0.86 : film ? 0.12 : 0.46)
      this.line = this.drums = this.queued = this.leadIn = undefined
    }
    if (live) {
      const time = now - this.origin
      const { track, offset, next } = movement(time)
      const start = this.origin + Math.floor(time / LENGTH) * LENGTH
      this.load(track)
      this.load('drums')
      this.drums ??= this.begin('drums', this.origin, this.drumLevel, 0.44, true)
      if (this.line && Math.abs(this.line.start - start) > 0.1) {
        // A mute can span several movements, even a complete repeat of the theme.
        this.line = this.queued && Math.abs(this.queued.start - start) < 0.1 ? this.queued : undefined
        this.queued = undefined
      }
      this.line ??= this.begin(track, start, MELODY, offset < 0.1 ? 0.018 : 0.16)
      if (offset >= LENGTH - 10) this.load(next)
      if (offset >= LENGTH - 1 && this.line) this.queued ??= this.begin(next, start + LENGTH, MELODY, 0.004)
      // Keep only the playing and upcoming movements decoded alongside the drum loop.
      for (const key of this.buffers.keys())
        if (key !== track && key !== next && key !== 'drums') this.buffers.delete(key)
      return
    }
    const ending = scene === 'victory' || scene === 'defeat'
    const name = scene === 'title' ? 'prologue' : scene === 'opening' ? 'overture' : ending ? scene : 'vale'
    this.load(name)
    if (scene === 'lobby' || scene === 'title') {
      this.load('overture')
      this.load('vanguard')
    }
    // Start on the last one, two or three bars of the prelude so that the
    // instrumental entrance and horse are always in sync with the cavalry shot.
    if (scene === 'opening' && elapsed < 0) {
      this.load('vanguard')
      this.leadIn ??= this.begin('vanguard', this.origin - 6, 1, 0.016)
    }
    if (scene === 'opening' && elapsed > 10) this.load('advance')
    this.line ??= this.begin(
      name,
      this.origin,
      film ? 1 : ending ? 0.86 : scene === 'lobby' ? 0.67 : 0.47,
      film || ending ? 0.024 : 0.67,
      !film && !ending
    )
  }
}
