// Bake short original foley one-shots. The client only decodes them once and varies playback pitch.
import { join } from 'node:path'
const rate = 44100
const tau = 2 * Math.PI
let seed = 739
function noise() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 2147483648 - 1
}

class Take {
  data: Float64Array
  constructor(seconds: number) {
    this.data = new Float64Array(Math.floor(rate * seconds))
  }

  // A damped metal or wood resonance. Short initial pitch drops give the heavier impacts some weight.
  mode(at: number, frequency: number, amplitude: number, decay: number, bend = 0, rise = 0.0012) {
    const start = Math.floor(at * rate),
      phase = noise() * Math.PI
    for (let i = start; i < this.data.length; i++) {
      const t = (i - start) / rate
      const running = t + bend * 0.019 * (1 - Math.exp(-t / 0.019))
      this.data[i] +=
        amplitude *
        Math.sin(phase + tau * frequency * running) *
        Math.exp(-t / decay) *
        (1 - Math.exp(-t / rise))
    }
  }

  // A swept band of friction noise, from the rush of air ahead of a sword to a bowstring snapping taut.
  scrape(at: number, from: number, to: number, duration: number, gain: number, q = 0.85, rise = 0.04) {
    let x1 = 0,
      x2 = 0,
      y1 = 0,
      y2 = 0
    const start = Math.floor(at * rate)
    for (let i = start; i < Math.min(start + duration * rate, this.data.length); i++) {
      const u = (i - start) / rate / duration
      const a = (tau * from * Math.pow(to / from, u)) / rate
      const alpha = Math.sin(a) / (2 * q)
      const x = noise()
      const y = (alpha * (x - x2) + 2 * Math.cos(a) * y1 - (1 - alpha) * y2) / (1 + alpha)
      x2 = x1
      x1 = x
      y2 = y1
      y1 = y
      this.data[i] += gain * y * Math.pow(Math.min(1, u / rise), 1.2) * (1 - u) ** 2
    }
  }

  async write(name: string) {
    const b = Buffer.alloc(44 + this.data.length * 2)
    b.write('RIFF')
    b.writeUInt32LE(b.byteLength - 8, 4)
    b.write('WAVEfmt ', 8)
    b.writeUInt32LE(16, 16)
    b.writeUInt16LE(1, 20)
    b.writeUInt16LE(1, 22)
    b.writeUInt32LE(rate, 24)
    b.writeUInt32LE(2 * rate, 28)
    b.writeUInt16LE(2, 32)
    b.writeUInt16LE(16, 34)
    b.write('data', 36)
    b.writeUInt32LE(this.data.length * 2, 40)
    let peak = 0
    for (let i = 0; i < this.data.length; i++) {
      this.data[i] = Math.tanh(this.data[i]) * Math.min(1, (this.data.length - i) / 1500)
      peak = Math.max(peak, Math.abs(this.data[i]))
    }
    for (let i = 0; i < this.data.length; i++)
      b.writeInt16LE(Math.round((30000 * this.data[i]) / peak), 44 + i * 2)
    await Bun.write(join(import.meta.dir, '..', 'public', 'audio', name + '.wav'), b)
  }
}

const sword = new Take(1.18)
sword.scrape(0, 380, 4900, 0.27, 2.25, 1.24, 0.38)
sword.scrape(0.054, 990, 5400, 0.21, 0.82, 1.75, 0.26)
sword.scrape(0.112, 4300, 880, 0.136, 1.4, 0.66, 0.014)
sword.scrape(0.119, 850, 310, 0.11, 1.66)
for (const [hz, amp, life] of [
  [190, 0.38, 0.026],
  [420, 0.25, 0.051],
  [873, 0.15, 0.136],
  [1472, 0.255, 0.224],
  [1494, 0.083, 0.096],
  [2152, 0.125, 0.128],
  [3017, 0.077, 0.139],
  [3942, 0.083, 0.064],
  [5843, 0.037, 0.045],
]) {
  sword.mode(0.114, hz, amp, life, 0.007)
  sword.mode(0.163, hz * 1.197, amp * 0.45, life * 0.71, -0.008)
}
sword.scrape(0.149, 3700, 6900, 0.238, 0.295, 2.53)
await sword.write('blade')

const bow = new Take(0.85)
bow.scrape(0, 1900, 380, 0.145, 1.26, 0.77, 0.014)
for (const [hz, amp, life] of [
  [147, 0.46, 0.063],
  [315, 0.32, 0.072],
  [618, 0.23, 0.077],
  [966, 0.145, 0.034],
  [1618, 0.118, 0.081],
]) {
  bow.mode(0.009, hz, amp, life, 0.48)
}
bow.scrape(0.029, 3200, 499, 0.49, 1.05, 2.15, 0.25)
bow.mode(0.052, 739, 0.087, 0.114, 0.32, 0.055)
bow.scrape(0.08, 4500, 760, 0.39, 0.72, 2.86, 0.18)
await bow.write('bow')

const shield = new Take(0.96)
for (const [at, pitch, level] of [
  [0, 1.18, 0.82],
  [0.186, 0.86, 1.12],
]) {
  shield.scrape(at, 2300, 352, 0.137, 1.44 * level, 0.48, 0.007)
  shield.scrape(at, 710, 119, 0.211, 2.1 * level, 0.64, 0.017)
  shield.scrape(at + 0.026, 1170, 430, 0.186, 0.55 * level, 0.86)
  for (const [hz, amp, life, bend] of [
    [82, 0.52, 0.113, 1.25],
    [132, 0.48, 0.071, 0.7],
    [199, 0.35, 0.076, 0.26],
    [261, 0.275, 0.123, 0.064],
    [421, 0.165, 0.085, 0.06],
    [797, 0.13, 0.059, 0.024],
    [1244, 0.105, 0.03, 0.042],
  ])
    shield.mode(at, hz * pitch, amp * level, life, bend)
}
shield.scrape(0.24, 1250, 270, 0.38, 0.46, 1.87)
await shield.write('shield')

// Several feathered shafts rush past in close succession. A falling pitch separates this sound
// from both the player's bowstring and the much lower double impact on a shield.
const flight = new Take(0.92)
flight.scrape(0, 4430, 630, 0.78, 1.32, 1.43, 0.44)
flight.scrape(0.06, 1420, 245, 0.81, 1.86, 0.82, 0.46)
for (let i = 0; i < 5; i++) {
  const start = 0.06 + i * 0.07
  const high = 3080 + noise() * 710
  flight.scrape(start, high, high * 0.43, 0.44, 0.55, 22, 0.53)
  flight.scrape(start + 0.072, high * 0.94, high * 0.55, 0.32, 0.72, 11, 0.32)
}
await flight.write('flight')

// Uneven, offset hoof strikes layered over the foot soldiers' common marching cadence.
const canter = new Take(0.81)
for (let i = 0; i < 3; i++)
  for (const [offset, weight] of [
    [0, 0.8],
    [0.082, 1],
    [0.19, 0.89],
    [0.255, 0.64],
  ]) {
    const at = i * 0.083 + offset + noise() * 0.009 + 0.011
    const level = weight / (1 + i * 0.72)
    const tune = 1 + noise() * 0.18
    canter.scrape(at, 780, 117, 0.157, 1.82 * level, 0.58, 0.036)
    canter.scrape(at, 1370, 488, 0.119, 0.34 * level, 1.98, 0.053)
    canter.mode(at, 63 * tune, 0.82 * level, 0.078, 1.28)
    canter.mode(at, 159 * tune, 0.42 * level, 0.051, 0.41)
    canter.mode(at, 352 * tune, 0.21 * level, 0.046, 0.21)
    canter.mode(at + 0.011, 451 * tune, 0.15 * level, 0.035, 0.18)
  }
await canter.write('canter')

// A splash starts with a low slap, then pockets of air popping through
// a short sheet of spray. The client varies pitch and spacing with the gait.
const ford = new Take(1.13)
ford.scrape(0.004, 369, 159, 0.62, 0.42, 0.51, 0.111)
ford.scrape(0.021, 2380, 799, 0.75, 0.24, 0.97, 0.17)
for (let i = 0; i < 8; i++) {
  const start = 0.02 + i * 0.068 + noise() * 0.012
  const power = (0.77 + noise() * 0.28) / (1 + i * 0.173)
  ford.scrape(start, 660 + noise() * 140, 198, 0.22, 0.95 * power, 0.83, 0.077)
  ford.scrape(start + 0.019, 1460, 4970, 0.41, 0.66 * power, 0.58, 0.29)
  ford.scrape(start + 0.067, 7300, 2790, 0.36, 0.2 * power, 0.99, 0.36)
  for (let j = 0; j < 29; j++) {
    const t = start + 0.201 * (1 + noise())
    const f = 332 * Math.pow(2, (1 + noise()) * 2.02)
    const level = power * (0.124 + 0.09 * noise())
    ford.mode(t, f, level, 0.0078 + noise() * 0.0035, -0.316, 0.00085)
    ford.scrape(t, f * 1.08, f * 1.83, 0.031, level * 1.4, 2.2, 0.059)
  }
}
await ford.write('splash')
