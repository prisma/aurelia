import { expect, test } from 'bun:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { CORPS, home, OPENING, openingSeconds } from '../src/game/shared'
import { begin, player } from '../src/game/simulation'
import { ranks } from '../src/game/ranks'
import { ground } from '../src/world/common'
import { soldier } from '../src/world/models'
import { film, FILM } from '../src/world/film'
import { ARRIVE, CROSS, TURN, flyover, inspection, liftedBlade, overview, pitchAt } from '../src/world/flyover'

test('all five rigs use finite indexed data and progressively lighter meshes at distance', () => {
  for (let kind = 0; kind < CORPS.length; kind++) {
    let lastVertices = Infinity
    for (let lod = 0; lod < 3; lod++) {
      const mesh = soldier(kind, lod)
      const count = mesh.attributes.position.count
      expect(mesh.isInstancedBufferGeometry).toBe(true)
      expect(count).toBeLessThan(lastVertices)
      lastVertices = count
      for (const key of ['position', 'normal', 'uv', 'rig', 'base']) {
        const attr = mesh.getAttribute(key)
        expect(attr.count).toBe(count)
        expect(Array.from(attr.array).every(Number.isFinite)).toBe(true)
      }
      expect(mesh.index!.count % 3).toBe(0)
      expect(Array.from(mesh.index!.array).every((i) => i >= 0 && i < count)).toBe(true)
      mesh.computeBoundingBox()
      expect(mesh.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.01)
      expect(mesh.boundingBox!.max.y).toBeGreaterThan(1.7)
      if (lod === 2) expect(count).toBeLessThan(300)
      mesh.dispose()
    }
  }
})

test('the fifteen-second intro only refers to valid formations and fits the instance pools', () => {
  expect(FILM).toBe(15)
  const camera = new PerspectiveCamera()
  for (let t = 0; t < FILM; t += 0.25) {
    const { units } = film(t, camera)
    expect(
      units.every(
        (f, i) =>
          f.id === i && (f.fighting === null || (units[f.fighting]?.owner !== f.owner && !!units[f.fighting]))
      )
    ).toBe(true)
    expect(units.length).toBeLessThanOrEqual(56)
    for (let kind = 0; kind < CORPS.length; kind++) {
      const instances = units.filter((f) => f.kind === kind).length * CORPS[kind].soldiers
      expect(instances).toBeLessThanOrEqual(2400)
    }
  }
})

test('each flyover visits every opponent first, then the player, then the matching tactical view', () => {
  expect(OPENING).toBe(20)
  for (const n of [2, 3, 4, 5]) {
    for (let seat = 0; seat < n; seat++) {
      for (const aspect of [4 / 3, 1.5, 16 / 10, 16 / 9, 21 / 9]) {
        const cam = new PerspectiveCamera(45, aspect, 0.18, 1950)
        const shots: number[] = []
        let valid = true,
          ownClose = false
        for (let i = 0; i <= openingSeconds(n) * 10; i++) {
          const current = flyover(i / 10, cam, seat, n)
          if (shots.at(-1) !== current) shots.push(current)
          const { x, y, z } = cam.position
          if (!Number.isFinite(x + y + z + cam.fov) || y - ground(x, z) < 1) valid = false
          if (current === seat && y - ground(x, z) < 2) ownClose = true
        }
        expect(valid && ownClose).toBe(true)
        expect(shots.slice(-3)).toEqual([-1, seat, -2])
        expect(new Set(shots.filter((id) => id >= 0)).size).toBe(n)
        expect(shots.length).toBe(n + 2)
        const { x, z, yaw, d } = overview(seat, n, aspect)
        const pitch = pitchAt(d)
        const endpoint = new Vector3(
          x + Math.cos(pitch) * d * Math.sin(yaw),
          ground(x, z) + 1.3 + Math.sin(pitch) * d,
          z + Math.cos(pitch) * d * Math.cos(yaw)
        )
        expect(cam.position.distanceTo(endpoint)).toBeLessThan(1e-4)
        expect(cam.fov).toBe(47)
        cam.updateMatrixWorld()
        cam.updateProjectionMatrix()
        for (let i = 0; i < n; i++)
          for (let kind = 0; kind < 5; kind++) {
            const start = home(i, n, kind)
            const p = new Vector3(start.x, ground(start.x, start.z) + 1, start.z).project(cam)
            expect(Math.abs(p.x)).toBeLessThan(0.96)
            expect(p.y).toBeLessThan(0.8)
            expect(p.y).toBeGreaterThan(-0.54)
          }
      }
    }
  }
})

test('the review shows each troop type, reverses from the front, and crosses to the player without cuts', () => {
  expect(CROSS).toBe(12)
  expect(ARRIVE - CROSS).toBe(2)
  const cam = new PerspectiveCamera(45, 1.6, 0.18, 1950)
  const dir = new Vector3()
  for (let n = 2; n <= 5; n++)
    for (let seat = 0; seat < n; seat++) {
      const lead = openingSeconds(n) - OPENING
      expect(lead).toBe(2 * (n - 2))
      const other = new Set<number>()
      for (let i = 0; i < lead; i += 2) {
        const foe = flyover(i, cam, seat, n)
        expect(foe).not.toBe(seat)
        expect(flyover(i + 1.99, cam, seat, n)).toBe(foe)
        expect(inspection(i + 1.99, n)).toBeUndefined()
        other.add(foe)
      }
      expect(other.size).toBe(n - 2)
      const seen = new Set<number>()
      for (const t of [1.73, 2.62, 5.19, 5.92, 8.27]) {
        const id = flyover(t + lead, cam, seat, n)
        expect(id).not.toBe(seat)
        expect(other.has(id)).toBe(false)
        const kind = inspection(t + lead, n)!.kind
        seen.add(kind)
        const a = home(id, n, kind)
        const d = Math.hypot(cam.position.x - a.x, cam.position.z - a.z)
        expect(d).toBeLessThan(kind === 4 ? 19 : 12)
        if (kind === 1) {
          cam.getWorldDirection(dir)
          expect(dir.x * Math.sin(a.angle) + dir.z * Math.cos(a.angle)).toBeLessThan(-0.95)
        }
      }
      expect(seen.size).toBe(CORPS.length)
      flyover(CROSS + lead, cam, seat, n)
      cam.getWorldDirection(dir)
      const ours = home(seat, n, 1)
      const target = new Vector3(ours.x, ground(ours.x, ours.z) + 1.4, ours.z).sub(cam.position).normalize()
      expect(target.dot(dir)).toBeGreaterThan(0.98)
      let worst = 0
      for (let i = 0; i <= 120 * OPENING; i++) {
        const t = i / 120
        flyover(t + lead, cam, seat, n)
        if (t > TURN) worst = Math.max(worst, cam.getWorldDirection(new Vector3()).angleTo(dir) * 120)
        cam.getWorldDirection(dir)
      }
      expect(worst).toBeLessThan(Math.PI / 2)
    }
})

test('the answering sword salute travels through the ranks and ends before command opens', () => {
  for (const t of [8.4, 15.11]) {
    expect(liftedBlade(t, 0, 0.5)).toBeGreaterThan(liftedBlade(t, 7, 0.5))
    expect(liftedBlade(t + 0.55, 7, 0.5)).toBe(1)
    expect(liftedBlade(t + 2, 7, 0.5)).toBe(0)
  }
})

test('each close-up holds the same front-rank soldier near the centre while the camera moves', () => {
  const cam = new PerspectiveCamera(45, 16 / 9, 0.18, 1950)
  const pt = new Vector3()
  for (let n = 2; n <= 5; n++) {
    const battle = begin(
      Array.from({ length: n }, (_, i) => player(i)),
      3
    )
    const roster = ranks(battle)
    for (let seat = 0; seat < n; seat++) {
      const lead = openingSeconds(n) - OPENING
      for (const [start, end, kind, slot] of [
        [0.75, 2, 4, 4],
        [2, 4, 3, 8],
        [4, 5.5, 2, 7],
        [5.5, 7, 0, 8],
        [7, 7.84, 1, 8],
        [14.5, 16.45, 1, 11],
      ]) {
        const deployment = flyover(start + lead, cam, seat, n)
        const id = deployment * CORPS.length + kind
        const man = roster.men.find((m) => m.group.f.id === id && m.slot === slot)!
        const height = ground(man.x, man.z) + (kind === 4 ? 2.26 : 1.57)
        let left = 1,
          right = -1,
          top = 1,
          bottom = -1
        for (let i = Math.ceil(start * 60); i < end * 60; i++) {
          flyover(i / 60 + lead, cam, seat, n)
          cam.updateProjectionMatrix()
          cam.updateMatrixWorld()
          pt.set(man.x, height, man.z).project(cam)
          left = Math.min(left, pt.x)
          right = Math.max(right, pt.x)
          top = Math.min(top, pt.y)
          bottom = Math.max(bottom, pt.y)
        }
        expect(Math.max(Math.abs(left), Math.abs(right))).toBeLessThan(0.27)
        expect(right - left).toBeLessThan(0.12)
        expect(bottom - top).toBeLessThan(0.23)
      }
    }
  }
})
