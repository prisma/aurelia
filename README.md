# Aurelia

A real-time strategy game and **WebSockets demo for [Prisma Compute](https://www.prisma.io/compute)**. Two to five commanders lead up to 2,960 soldiers into battle. One Bun process in the region you choose runs the entire match, from the first cavalry charge to the last soldier standing.

[**Play Aurelia**](https://dkzii8clwuf89o6to882ramh.fra.prisma.build/) · [Skip to the regional lobby](https://dkzii8clwuf89o6to882ramh.fra.prisma.build/regions) · [Run locally](#run-locally) · [Deploy to Compute](#deploy-to-prisma-compute)

[![Aurelia on Prisma Compute. Five regional lobbies show waiting players, a countdown and a live battle you can watch.](docs/images/regions.jpg)](https://dkzii8clwuf89o6to882ramh.fra.prisma.build/regions)

## Try it in two tabs

1. Open the [lobby](https://dkzii8clwuf89o6to882ramh.fra.prisma.build/regions) and **Join** a nearby region. If you’re alone, choose **Add computer player**. With friends, join the same region. Choose **Start now** when ready.
2. Open the lobby in a second tab and choose **Watch**. You'll see the same battle with an independent camera. Spectators take no player seats.
3. After the flyover, press **5** in the first tab to select the cavalry, **G** to engage, then **F** to ride with them. Press **F** again to return to command.
4. Press **N** for live WebSocket activity. Compare the rate of incoming state updates with the frame rate of the 3D scene.

![Five-player local game. Cavalry approach a river under fire while the WebSocket panel reports 10 updates per second and 60 fps.](docs/images/websockets.jpg)

*Local five-player capture. The 1 ms round trip is over loopback. [See measurements from a live match in Singapore.](docs/websockets.md#one-match-on-prisma-compute)*

## How WebSockets keep the game responsive

Selecting the first army's cavalry and pressing **G** sends a 27-byte JSON payload over an open WebSocket.

```json
{"type":"engage","ids":[4]}
```

- **One short path.** The lobby uses HTTP to find games. A normal link takes you to the chosen region, where [Bun upgrades `/ws`](src/server.ts) on the same port. Orders go straight to the process running the battle. Updates arrive over that same connection without waiting for a browser poll.
- **One decision for everyone.** The [server](src/game/room.ts) checks who owns the formation and simulates all 64 riders in 100 ms steps. It encodes each [snapshot](src/game/frames.ts) once and sends it to commanders and spectators. Each soldier takes six bytes. Every snapshot stands alone, so a new spectator can start watching immediately.
- **Smooth motion between updates.** Camera movement and order sounds respond locally. The [renderer](src/world/motion.ts) blends consecutive snapshots with about 130 ms of deliberate delay to absorb uneven arrivals. At 60 fps, the browser can draw roughly six frames per server update. The server decides hits and casualties.

[Follow the order through the code](docs/websockets.md) to inspect the wire format, measure latency and see how reconnects work.

## Run locally

Use [Bun](https://bun.com/docs/installation) 1.5 and a browser with WebGL 2. No account, database or service token is required.

```sh
git clone https://github.com/prisma/aurelia.git
cd aurelia
bun install --frozen-lockfile
bun run start
```

Open [localhost:3000](http://localhost:3000) for the intro or [go straight to the waiting room](http://localhost:3000/play). The single-server setup skips region selection.

| Command | What to try |
| --- | --- |
| `bun run five` | Open the printed URL. Four additional WebSocket clients join and issue orders. |
| `bun run regions` | Run five independent services and open the [local regional lobby](http://127.0.0.1:4010/regions). |
| `bun run check` and `bun run test` | Type-check the project and run the simulation, rendering and WebSocket tests. |
| `bun run compute build` | Package the server, client and game assets for Compute. |

## Deploy to Prisma Compute

To host one game in one region, run these commands from the repository root with Bun and [Node.js](https://nodejs.org/) installed. Choose your Prisma workspace when the browser opens.

```sh
bun install --frozen-lockfile
bunx prisma@8.0.1 auth login
bun run deploy
```

Share the URL the CLI prints. After the intro, everyone joins the same waiting room. WebSockets work out of the box.

The first deploy creates `aurelia-solo` in Frankfurt. Run `bun run deploy` again to update it. To choose another region, see the [deployment guide](docs/deployment.md#single-region).

[Controls and tactics](docs/gameplay.md) · [WebSocket protocol](docs/websockets.md) · [Regional deployment and testing](docs/deployment.md)

## License

[Apache License 2.0](LICENSE). See the [artwork notes](docs/art.md), [audio credits](docs/sound.md) and third-party licenses for [Three.js](docs/three-LICENSE.txt), [Cinzel](public/fonts/cinzel-LICENSE.txt) and [Manrope](public/fonts/manrope-LICENSE.txt).
