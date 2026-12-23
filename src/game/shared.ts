export const CAPACITY = 5
export const COUNTDOWN = 60
export const TIME_LIMIT = 3600
export const OPENING = 20
export const openingSeconds = (players: number) => OPENING + 2 * Math.max(0, players - 2)
export const DRAW = -1
export const RADIUS = 432
export const DEPLOYMENT = 302
export const RALLY = 100
export const RALLY_DURATION = 20
export const RALLY_BONUS = 0.5
export const HOUSES = [
  { name: 'Aurelius', color: '#db4136', cloth: '#b11c14' },
  { name: 'Cassius', color: '#559ef0', cloth: '#1755af' },
  { name: 'Valerius', color: '#43bc88', cloth: '#0d8357' },
  { name: 'Octavius', color: '#bd87ff', cloth: '#7333b1' },
  { name: 'Severus', color: '#ffac40', cloth: '#e88215' },
]
export const CORPS = [
  {
    name: 'Legionaries',
    soldiers: 160,
    speed: 2.65,
    range: 13,
    power: 1.08,
    note: 'All-round infantry. Strong against spears.',
  },
  {
    name: 'Praetorians',
    soldiers: 128,
    speed: 1.5,
    range: 13,
    power: 1.32,
    note: 'Heavy armour. Very slow march, strong in a stand.',
  },
  {
    name: 'Spearmen',
    soldiers: 144,
    speed: 2.9,
    range: 15,
    power: 1,
    note: 'Long reach. Devastating against cavalry.',
  },
  {
    name: 'Archers',
    soldiers: 96,
    speed: 3.5,
    range: 72,
    power: 0.65,
    note: 'Keep archers behind Praetorians or Legionaries. Uncovered archers are vulnerable to volleys and charges.',
  },
  {
    name: 'Cavalry',
    soldiers: 64,
    speed: 11.2,
    range: 16,
    power: 1.05,
    note: 'Fastest on the field. Flank the enemy and ride down archers.',
  },
]
export const ARMY_SIZE = CORPS.reduce((sum, unit) => sum + unit.soldiers, 0)
export type Point = { x: number; z: number }
export type Phase =
  | 'formed'
  | 'flank'
  | 'charge'
  | 'melee'
  | 'broken'
  | 'regroup'
  | 'wheel'
  | 'volley'
  | 'skirmish'
  | 'flee'
  | 'halted'
export function dimensions(kind: number) {
  return {
    cols: kind === 4 ? 8 : 16,
    gap: [1.21, 1.24, 1.28, 1.32, 2.28][kind],
    row: kind === 4 ? 2.96 : 1.32,
  }
}
export type Player = {
  id: number
  bot: boolean
  online: boolean
  troops: number
  rallied: number
  resigned: boolean
}
export type Formation = Point & {
  id: number
  owner: number
  kind: number
  hp: number
  angle: number
  goal: Point | null
  target: number | null
  seeking: boolean
  fighting: number | null
  brace: boolean
  strikeAt: number
  victim: number | null
  moving: boolean
  charge: number
  phase?: Phase
  cohesion?: number
  spread?: number
  volleyAt?: number
  aim?: number
  arrows?: number[]
  flight?: number
  hitAt?: number
  struckBy?: number
  screen?: number | null
  fallBack?: Point | null
  via?: Point | null
  crossing?: Point[]
}
export type Battle = {
  players: Player[]
  formations: Formation[]
  time: number
  winner: number | null
  reason: string
  serial: number
  opening?: boolean
  ranks?: Uint8Array
}
export type Snapshot = {
  type: 'state'
  stage: 'lobby' | 'battle' | 'result'
  countdown: number | null
  players: Player[]
  battle: Battle | null
}
export type Order = {
  type: 'move' | 'engage' | 'attack' | 'stop' | 'brace' | 'rally'
  ids: number[]
  x?: number
  z?: number
  target?: number
}
export type Action = Order | { type: 'computer' | 'start' | 'resign' | 'again' }
export type Packet =
  Snapshot | { type: 'seat'; id: number | null; token: string } | { type: 'pong'; stamp: number }
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const strength = (f: Formation) =>
  f.hp <= 0 ? 0 : Math.max(1, Math.round((f.hp * CORPS[f.kind].soldiers) / 100))
export const timeString = (n: number) =>
  [Math.floor(n / 60), Math.floor(n % 60)].map((i) => String(i).padStart(2, '0')).join(':')
export function within(x: number, z: number, radius = RADIUS): Point {
  const factor = radius / Math.max(radius, Math.hypot(x, z))
  return { x: x * factor, z: z * factor }
}
// Angles measure clockwise rotation from the positive Z axis.
export function home(index: number, count: number, kind: number) {
  const a = (index * Math.PI * 2) / count
  const side = [-24, 0, 24, -12, 48][kind],
    back = [0, 0, 0, 19, 4][kind] + DEPLOYMENT
  return {
    x: side * Math.cos(a) + back * Math.sin(a),
    z: back * Math.cos(a) - side * Math.sin(a),
    angle: a + Math.PI,
  }
}
