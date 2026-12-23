# Playing Aurelia

[Open the lobby](https://cw4q9ryc7zo8cvauqxt1bysj.ewr.prisma.build/regions) and choose a region close to the people playing. Everyone in a match needs to pick the same region.

## Join or watch

- **Join** opens the selected region’s waiting room. The directory counts human commanders. A computer appears separately during the countdown. **Change region** leaves the room and releases your seat.
- **Watch** opens a running battle at its current time, including a flyover already in progress. Click any army’s banner to follow it. Drag to orbit, scroll to zoom and press **F** to return to the overview. The map, camera, sound and network panel work while spectating.
- **Regions** returns to the directory. After a reset, viewers return there automatically. Watching never claims a seat, submits orders or puts a viewer into the next game. Only commanders can initiate a rematch.

## Start a battle

The first player can add a computer opponent. The second seat starts a 60-second countdown. Any commander can select **Start now**.

The opening flyover lasts 20 seconds with two commanders, plus two seconds for each additional commander. Orders unlock when the camera reaches the command view. The match clock includes the flyover.

Press **G** with no selection to engage with the whole army. Press **5** and **F** to follow the cavalry. Tap **F** again to pull back. You can use **N** to see [WebSocket activity](websockets.md#read-the-network-panel).

Sound starts on the first click or keypress. The speaker button remembers your mute setting. Open **How to play** with the question mark to preview the attack and damage sounds.

## Explore the Aurelian Vale

The playable circle spans 864 map units. Armies muster 302 units from the centre. The waterfall and high aqueduct lie west and north, with the amphitheatre to the east and the harbour downstream. Use the citadel, grain fields, olive groves and stands of cypress to orient yourself. The skyline landmarks are scenery. Only defeating the other armies counts.

The winding river is passable along its full length. Both stone bridges and the middle of each of the three pale gravel fords allow a full-speed crossing. Deeper stretches slow the march by up to 28%. The server applies this to the cohort’s route. March orders that pass through a bridge follow its approaches. Cohorts narrow into columns for the deck and spread back out on the far bank. The renderer checks the water level at each soldier's feet for wakes, spray and sound.

Press **M** or the expand button beside the minimap to open the detailed north-up chart. It shows the viewing area, live troop positions and destinations of selected cohorts. Click to move the camera or right-click with troops selected to issue a long-range march. **M** or **Esc** closes the chart and preserves the selection.

## Command your army

Each commander starts with 592 soldiers in five cohorts. **The last army standing wins.** Fallen soldiers stay out. Conceding removes the entire army. The numbers in the upper left are surviving soldiers. Eliminated commanders can watch until the end. If all remaining armies fall in the same exchange, or more than one survives the **60-minute** limit, the battle ends in a draw.

For a quick start against the computer, press **G** to engage. Select the spearmen with **3**, then click the enemy horse standard to intercept a cavalry charge. Select your riders with **5** and click an enemy bow standard. If infantry guard the archers, the riders look for a route around the line. A new march or attack order overrides their route.

| Cohort      | Starting strength | Base speed in map units per second | Tactics                                                                                                            |
| ----------- | ----------------: | ---------------------------------: | ------------------------------------------------------------------------------------------------------------------ |
| Legionaries |               160 |                               2.65 | Close with spearmen and lock down their front.                                                                     |
| Praetorians |               128 |                               1.50 | March these heavily armoured guards early, then brace to absorb a charge.                                          |
| Spearmen    |               144 |                               2.90 | Keep their long weapons between riders and your archers.                                                           |
| Archers     |                96 |                               3.50 | Use the Screened / Exposed indicator. Engage lets archers follow a friendly screen and reposition between volleys. |
| Cavalry     |                64 |                              11.20 | Hunt archers on Engage, wheel away after contact and charge again. Avoid head-on fights with spears.               |

## Controls

| Action                           | Control                                                                                   |
| -------------------------------- | ----------------------------------------------------------------------------------------- |
| Select troops                    | Click a formation, its standard or portrait, or press 1–5                                 |
| Select several                   | Drag a rectangle, Shift-click or Shift + A for all                                        |
| March                            | Click the ground with troops selected                                                     |
| Engage                           | G or the Engage button, using the selected cohorts or the whole army if none are selected |
| Attack                           | Click a hostile formation or its standard                                                 |
| Halt / brace / rally             | Shift + S / B / R                                                                         |
| Move camera                      | WASD, arrows, right drag, or click and drag the minimap                                   |
| Turn / zoom                      | Q and E / wheel, trackpad or – and +                                                      |
| Focus                            | Space or double-click a portrait                                                          |
| Watch a cohort                   | F or the camera button. Drag to orbit, scroll to zoom, 1–5 to switch. F returns           |
| Expand / close map               | M or the button on the minimap                                                            |
| Long-range order                 | Right-click the minimap or expanded chart                                                 |
| Show connection and frame timing | N                                                                                         |
| Deselect / guide                 | Esc                                                                                       |
| Concede                          | Help → Concede battle → Confirm surrender                                                 |

**Follow is opt-in.** Select one cohort and press **F**, or press **F** first and choose a cohort. The camera settles behind it and looks past its standard towards the enemy. Drag for a temporary orbit or scroll to adjust the distance. You can still issue orders. Press **F** again to pull back and stop following without leaving fullscreen. Ordinary selection keeps the command camera in place.

## Tactics

**Archer protection is directional.** Place Praetorians or Legionaries within 26 map units between the archers and the threat. Surviving strength and alignment affect how much protection they offer. An enemy that gets behind the screen can still cut down the archers. Watch the condition on the archer portrait, especially with opponents on multiple sides.

Brace reduces incoming damage by 25% while stationary. Rally boosts your army’s damage by 50% for 20 seconds and takes 100 seconds to recharge. It becomes available when one of your cohorts is attacking. Moving breaks a brace. Attacking cohorts continue to seek new opponents after a target falls. Halt cancels pursuit. Idle troops still fight enemies in range.

Each soldier has a permanent roster slot. Soldiers leave formation to fight opponents in reach. When a soldier falls, the survivors close holes and form progressively narrower ranks. Sustained pressure breaks cohesion and can force a withdrawal to regroup. When a cohort falls to 32% strength or less and is badly outnumbered at close quarters, survivors flee for 3.8 seconds on horseback or 5.5 seconds on foot. They stop for five seconds and abandon the old pursuit. You can give them a new order during the retreat.

## What you hear

| Event                    | Sound and visual feedback                                                      |
| ------------------------ | ------------------------------------------------------------------------------ |
| Attack or Engage order   | A short rising horn acknowledges the order                                     |
| Your soldiers strike     | A ringing blade or a bowstring twang, with a gold highlight on the cohort card |
| Your soldiers take a hit | Two low shield impacts and a red flash on the struck cohort                    |

These combat cues come from [server-confirmed strikes](../src/client/contact.ts), including contacts outside the camera view. A spectator or uninvolved third army hears neither side’s personal alerts. Several units striking at once share an audio cue per side. Nearby hoofbeats and the rush of arrows follow the camera. Look for volleys arcing from individual bows, sparks where weapons collide, falling soldiers and the loss count beside each standard. The score changes between the title, lobby, army review, combat and result. Percussion builds as more cohorts engage. See the [sound credits and rebuild instructions](sound.md).
