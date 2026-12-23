import { advance, begin, issue, player } from '../src/game/simulation'
import { openingSeconds, timeString } from '../src/game/shared'

for (let count = 2; count <= 5; count++) {
  for (const approach of ['idle', 'engage', 'all AI']) {
    const battle = begin(
      Array.from({ length: count }, (_, i) => player(i, approach === 'all AI' || i > 0)),
      1
    )
    battle.time = openingSeconds(count)
    const extra = new Set<number>()
    if (approach === 'engage') issue(battle, battle.players[0], { type: 'engage', ids: [0, 1, 2, 3, 4] })
    let contact = -1
    let defeat = -1
    while (battle.winner === null) {
      advance(battle, 0.1, extra)
      if (contact < 0 && battle.formations.some((f) => f.hitAt !== undefined)) contact = battle.time
      if (defeat < 0 && !battle.players[0].troops) defeat = battle.time
      if (approach === 'engage') issue(battle, battle.players[0], { type: 'rally', ids: [] })
    }
    console.log(
      count,
      approach,
      'first hit',
      timeString(contact),
      'seat 1',
      battle.winner === 0 ? 'won' : defeat < 0 ? 'draw' : timeString(defeat),
      timeString(battle.time),
      battle.reason,
      battle.players.map((p) => p.troops)
    )
  }
}
