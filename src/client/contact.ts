import type { Battle, Formation } from '../game/shared'

export type Strike = { source: Formation; target: Formation; arrow?: boolean }
export type Exchange = { outgoing: Strike[]; incoming: Strike[] }

// Capture each side separately. A volley has a release and a later impact, and a dispersed cohort can
// hit several different opponents in one tick. Never replay old alerts on a reconnect or rematch.
export function contact(previous: Battle | undefined, current: Battle, seat: number | null): Exchange {
  const result: Exchange = { outgoing: [], incoming: [] }
  if (seat === null || !previous || previous.serial !== current.serial || previous.time > current.time)
    return result
  function recent(t: number | undefined, prev: number | undefined) {
    return t !== undefined && t > (prev ?? -10) && current.time - t < 0.65
  }
  for (const f of current.formations) {
    if (f.owner !== seat) continue
    const old = previous.formations[f.id]
    if (f.aim !== undefined && recent(f.volleyAt, old.volleyAt)) {
      result.outgoing.push({ source: f, target: current.formations[f.aim], arrow: true })
    } else if (f.victim !== null && (f.kind !== 3 || f.phase === 'melee') && recent(f.strikeAt, old.strikeAt)) {
      result.outgoing.push({ source: f, target: current.formations[f.victim] })
    }
    if (f.struckBy !== undefined && recent(f.hitAt, old.hitAt)) {
      result.incoming.push({ source: current.formations[f.struckBy], target: f })
    }
  }
  return result
}
