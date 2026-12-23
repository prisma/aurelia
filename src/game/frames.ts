import type { Packet } from './shared'

// Positions are in 1/64 map units, followed by facing and pose. Array index is a permanent soldier ID.
// Every message stands alone, so a late join, a reconnect and a skipped render frame need no history.
export const STRIDE = 6
export const FIGHT = 8
export const SWING = 16
export const HURT = 32
export const RUN = 64
export const DEAD = 128
export const GONE = 255
export const SCALE = 64
export const RADIAN = (2 * Math.PI) / 256
export const REST = 24
export const bodyAge = (flags: number) => (flags < DEAD + 32 ? (flags - DEAD) * 0.1 : flags - DEAD - 32 + 3.2)
export const coordinate = (bytes: Uint8Array, i: number) => ((bytes[i] | (bytes[i + 1] << 8)) - 32768) / SCALE
const decoder = new TextDecoder()
const encoder = new TextEncoder()
export function frame(text: string, soldiers: Uint8Array) {
  const json = encoder.encode(text)
  const buffer = new Uint8Array(2 + json.length + soldiers.length)
  buffer[0] = json.length
  buffer[1] = json.length >> 8
  buffer.set(json, 2)
  buffer.set(soldiers, 2 + json.length)
  return buffer
}
export function packet(data: string | ArrayBuffer): Packet {
  if (typeof data === 'string') return JSON.parse(data)
  const bytes = new Uint8Array(data)
  const start = (bytes[0] | (bytes[1] << 8)) + 2
  const result: Packet = JSON.parse(decoder.decode(bytes.subarray(2, start)))
  if (result.type === 'state' && result.battle) result.battle.ranks = bytes.subarray(start)
  return result
}
