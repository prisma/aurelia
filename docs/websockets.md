# How Aurelia uses WebSockets on Prisma Compute

Try [the two-tab demo](../README.md#try-it-in-two-tabs) with the browser's Network panel open. Select **WS**, then the connection ending in `/ws`. Watch the outgoing messages as you select the cavalry, press **G** and move the camera. Only the order needs to reach the server. Camera controls stay in your tab.

## From the lobby to the battlefield

The [regional directory](../src/directory.ts) uses ordinary HTTP. It shows the population of each room without opening a WebSocket or reserving a place in any of them. Pick a region close to the group to shorten the network round trip. Every player in the match connects directly to that one service.

A link to `/play` or `/watch` loads the chosen region. The [browser](../src/client/session.ts) opens a single `wss://<host>/ws` connection on HTTPS, or `ws://<host>/ws` on local HTTP. [Bun.serve](../src/server.ts) handles the HTTP upgrade and subsequent messages on the same port. The socket stays open from the waiting room through the result.

```mermaid
sequenceDiagram
    participant C as Commander
    participant R as Bun on Prisma Compute
    participant S as Spectator
    C->>R: WebSocket hello with ranks enabled
    R-->>C: Private seat and current state
    Note over C,R: The battle begins
    S->>R: WebSocket hello as spectator
    R-->>S: No seat and a complete snapshot
    C->>R: Engage cavalry
    R->>R: Validate commander and formation
    loop Each simulation update
        R->>R: Advance battle and encode once
        R-->>C: Binary snapshot
        R-->>S: Same binary snapshot
    end
```

## One order, 64 riders

1. **Input.** [The battle UI](../src/client/battle.ts) plays the order cue locally and sends `{"type":"engage","ids":[4]}` for the first army's cavalry. That is 27 UTF-8 bytes before framing. The message identifies a formation. It contains no soldier coordinates, damage values or player identity.
2. **Validation.** [Room.action](../src/game/room.ts) finds the commander assigned to the connection. It ignores orders from spectators and locks commands during the opening flyover. [issue](../src/game/simulation.ts) limits the selection to living cohorts belonging to that commander.
3. **Simulation.** The server advances the battle in fixed 100 ms steps. [Ranks](../src/game/ranks.ts) resolves movement, nearby opponents, strikes, wounds and deaths for individual soldiers. A spatial grid keeps the search for nearby soldiers local.
4. **Delivery.** The room serializes the shared state once per broadcast. Bun pushes it to each connected game client, with WebSocket compression when negotiated. No other region or database participates in resolving the order.
5. **Display.** The browser draws [interpolated poses](../src/world/motion.ts) on animation frames and plays [combat cues](../src/client/contact.ts) from confirmed strikes. Two people can follow different soldiers and still see the same losses.

## What travels over the socket

[Message types](../src/game/shared.ts) and the [frame codec](../src/game/frames.ts) are shared by the server and client.

| Direction | Format | Example or contents |
| --- | --- | --- |
| Browser → server | Text | `{"type":"hello","ranks":1}` requests a player seat and binary soldier data. A reconnect also sends the saved seat token. |
| Browser → server | Text | `{"type":"hello","role":"spectator","ranks":1}` joins read-only. |
| Server → one browser | Text | `seat` assigns a commander ID and private resume token. A spectator receives a null ID and an empty token. |
| Browser → server | Text | Orders such as `{"type":"move","ids":[0],"x":-50,"z":-22}` or lobby actions such as `{"type":"start"}`. |
| Both directions | Text | `ping` and `pong` carry the same client timestamp. |
| Server → all | Text | Waiting room state, including players and countdown. |
| Server → game clients | Binary | A complete battle snapshot for clients that requested `ranks: 1`. |

The first two bytes of a binary snapshot give the little-endian byte length of the UTF-8 JSON state that follows. After that JSON come fixed-size soldier records in permanent roster order.

| Soldier offset | Size | Contents |
| --- | ---: | --- |
| 0 | 2 bytes | X coordinate, unsigned little-endian. Subtract 32,768 and divide by 64 for map units. |
| 2 | 2 bytes | Z coordinate, same encoding. |
| 4 | 1 byte | Heading in 1/256 turns. |
| 5 | 1 byte | Speed and action flags for a living soldier, or time since death and eventual removal. |

Five armies × 592 soldiers × 6 bytes = **17,760 bytes** of soldier data per snapshot, plus the header and JSON, before compression. Complete snapshots use more bandwidth than deltas. In return a spectator or reconnecting player can render the next message without a replay or a separate resynchronization request.

## Where the time goes

An open connection lets an order leave immediately and lets the server push the result as soon as it has an update. The trip still takes time. The order travels to the region, the next simulation step incorporates it, the snapshot travels back, and the browser chooses when to present it.

The [battle clock](../src/client/battle.ts) keeps up to five samples and targets about **130 ms** of playback delay. That gives the renderer two positions to blend even when snapshots arrive a little early or late. It adjusts playback speed gently, stops at the latest confirmed state during a stall, and catches up after longer gaps. This trades some visual latency for steadier motion. Selection, sound feedback for commands and camera movement remain local.

At a 60 Hz display refresh, the browser has about 16.7 ms per frame. [Instanced models](../src/world/army.ts), [GPU animation](../src/world/troop-shader.ts) and [terrain caching](../src/world/landscape.ts) help it draw several frames between server updates. The 3D drawing buffer scales separately from the interface.

## Read the network panel

Press **N** after the flyover. [The panel](../src/client/traffic.ts) shows twelve seconds of incoming traffic and uses a two-second window for rates.

| Reading | What it measures |
| --- | --- |
| Round trip | The most recent application ping and pong, measured on the browser's own clock every four seconds. |
| State updates | State messages received per second. Expect about 10 during battle, with extra updates for events such as joins. |
| Incoming state | Incoming application data after WebSocket decompression. Transport headers are excluded. |
| Frame rate and frame time (p95) | Browser animation frequency and the interval within which 95% of recent frames completed. |
| 3D buffer | The pixel dimensions of the scene currently being rendered. |

For a local five-player test run `bun run five`. Open the printed URL and choose **Start now**. Four [Bun WebSocket clients](../scripts/five.ts) join, receive the same snapshots as the browser and send Engage orders when the 26-second flyover ends. Only the browser renders the scene. Press **G**, then **5** and **F**, and compare timing in follow and command views. The server stops 30 seconds after the last browser leaves.

## One match on Prisma Compute

On 23 December 2026 a commander client played a computer opponent in Singapore while a second client watched. The battle ran for 431.6 seconds and ended with 203 soldiers left on the winning side. Both clients connected from the same test location.

| Client | Distinct snapshots | Median ping RTT | Median gap between snapshots | p95 gap |
| --- | ---: | ---: | ---: | ---: |
| Commander | 4,317 | 43 ms | 100 ms | 106 ms |
| Spectator | 4,315 | 46 ms | 100 ms | 107 ms |

The spectator joined two ticks later. The hashes of the soldier records agreed on **all 4,315 shared ticks**. Neither client disconnected or missed a tick while connected. The [recorded data](singapore-match.json) also includes the largest gaps and troop counts over time.

These numbers describe a single run. Ping measures a round trip and the gaps measure delivery cadence. Measuring the delay from a click to visible movement would also require timing the simulation and rendering. Use the [local multi-region test](deployment.md#verify-the-deployment) to check agreement between clients on your own machine.

## Reconnecting

The client keeps the commander's seat token in tab-scoped `sessionStorage`. It checks for stale traffic every four seconds and closes a socket after more than 16 seconds of silence. Retries start at 500 ms and back off to six seconds. Bun caps queued output at 256 KiB per connection and closes an overloaded socket so the client can reconnect to current state.

During a battle the computer can issue orders for a commander who has been offline for ten seconds. Reconnecting in the same tab with the saved token restores the seat while the match still exists. Watching never uses a saved token. If all commanders leave, the room resets after 45 seconds. Restarting the process clears the in-memory match.

See [Prisma Compute WebSockets](https://www.prisma.io/docs/compute/request-timeout#run-a-websocket-server), [Bun's WebSocket API](https://bun.com/docs/runtime/http/websockets) and [Aurelia's live-socket tests](../tests/websocket.test.ts).
