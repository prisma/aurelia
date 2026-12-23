# Running Aurelia on Prisma Compute

Each service owns one match in memory. The same Bun server handles assets, the HTTP lobby and [WebSocket traffic](websockets.md). Deploy one running instance per room. Splitting players across independent processes would split the game state. A restart or deployment clears the room, so schedule releases between matches.

## Start locally

```sh
bun install --frozen-lockfile
bun run start
```

Open [the local game](http://localhost:3000) or [skip the intro](http://localhost:3000/play). Standalone mode opens one waiting room directly. The project pins Bun 1.5.0 and includes the matching binary as a development dependency. The startup log and `/health` report the version in use.

- `bun run dev` watches for server changes. A restart resets the match.
- `bun run five` starts an isolated room on a free loopback port with [four additional WebSocket clients](../scripts/five.ts). The browser occupies the fifth seat.
- `bun run regions` starts five [local services](../scripts/regions.ts) on loopback ports 4010–4014. Open [the directory](http://127.0.0.1:4010/regions). Set `PORT` to change the first port. Ctrl+C stops all five processes.

## Single region

Follow the [single-region quick start](../README.md#deploy-to-prisma-compute) with Bun 1.5 and a [Node.js version supported by the Prisma CLI](https://www.prisma.io/docs/prisma-compute/deploy). The default project is `aurelia-solo` in Frankfurt (`eu-central-1`). To host in US East instead, use the following command for the first deploy and each update.

```sh
PRISMA_REGION=us-east-1 bun run deploy
```

Use one of the region IDs below. To deploy a separate copy, pass a new project name, for example `bun run deploy --name my-aurelia`. Keep the same project name and region for updates.

[The deploy script](../scripts/compute.ts) bundles the Bun server, the browser client including Three.js, and the public game assets in a temporary directory. It runs [`prisma deploy`](https://www.prisma.io/docs/cli/deploy) there and removes the directory afterwards. The game reads `PORT` and serves HTTP and WebSockets on the same port. A standalone game skips region selection and reports `local` at `/health`, even on Compute.

## Regional services

| Region | Compute ID | Live directory |
| --- | --- | --- |
| US East | `us-east-1` | [US East lobby](https://t49c4tm8aheya0z6gz1vvrum.ewr.prisma.build/regions) |
| US West | `us-west-1` | [US West lobby](https://qfr7w2yr3knhr4j4vjmqykul.sjc.prisma.build/regions) |
| Frankfurt | `eu-central-1` | [Frankfurt lobby](https://dkzii8clwuf89o6to882ramh.fra.prisma.build/regions) |
| Tokyo | `ap-northeast-1` | [Tokyo lobby](https://leg7s8n9jdvm7yy6lsgfjij6.nrt.prisma.build/regions) |
| Singapore | `ap-southeast-1` | [Singapore lobby](https://oe7xv6fcnyioxtlqe49pjnq3.sin.prisma.build/regions) |

Each [region](../src/game/regions.ts) serves the same list. The browser requests individual rows from the current service every 2.6 seconds while the list is visible. The [directory](../src/directory.ts) reads its own row from memory and fetches peer summaries over HTTPS. It coalesces concurrent requests and caches each completed response for 1.2 seconds. A slow peer only delays its own row.

**Join** and **Watch** are regular links to the destination service. Each game tab connects to the selected region and stays there until it leaves. Neither the directory nor the region you originally visited relays game traffic.

| Route | Behavior |
| --- | --- |
| `GET /api/lobby` | Public summary for this region. Includes stage, waiting humans, total players, computers, capacity, spectators, countdown and elapsed seconds. Contains no roster, seat tokens or orders. |
| `GET /api/regions` | All configured services with their stable public URLs and status. The local row is read directly. Peers exchange ordinary HTTP requests to `/api/lobby` only. |
| `GET /api/regions?region=us-west-1` | One row. The browser refreshes each row independently while the directory is visible. Concurrent reads share a short cache and one in-flight request. Transient errors get one retry. An unavailable service has null status and a disabled link. |
| `GET /health` | Running region, Bun version and, on Compute, the build identifier. |
| `/regions`, `/play`, `/watch` | Direct links that skip the title sequence. In regional mode only Play and Watch open a same-origin WebSocket at `/ws`. |

## Package the application

```sh
bun run check
bun run test
bun run compute build
```

The build uses no credentials. [The packaging script](../scripts/compute.ts) writes `output/aurelia-compute.tar.gz` containing the Compute manifest, a bundled Bun server, a minified browser client and the public game assets. To try the exact artifact locally, extract it to an empty directory and start the bundled entrypoint.

```sh
release=$(mktemp -d)
tar -xzf output/aurelia-compute.tar.gz -C "$release"
PORT=3100 bun "$release/bundle/src/server.js"
```

Open [the packaged game](http://localhost:3100/play). Packaging does not create services or deploy code.

## Deploy the five-region lobby

To reproduce the five-region deployment, create a Compute project with one service per row above. Give each service the logical ID `aurelia-<region>`, for example `aurelia-us-east-1`, and place it in the corresponding region. The deployment script discovers existing services and their public domains. It expects the full set even when promoting a single region.

Supply these variables to the deployment process through your shell or secret manager.

| Variable | Purpose |
| --- | --- |
| `PRISMA_PROJECT_ID` | Project containing your five Compute services. |
| `PRISMA_SERVICE_TOKEN` | Service credential authorized to manage those deployments. Keep it private and out of the repository, browser bundle and runtime service settings. |

```sh
bun run compute deploy all
```

To update just one service after setup, use `bun run compute deploy eu-central-1`. The script builds once, uploads to each target, checks the preview's region and release through `/health`, promotes it, verifies the public endpoint and stops the previous deployment. It checks for a busy room before both upload and promotion. If any region is busy or fails, the command exits with an error. Other regions may already have succeeded.

The script maps HTTP and WebSocket upgrades to port 3000. It sets three runtime variables on each service.

| Variable | Value |
| --- | --- |
| `AURELIA_REGION` | Local region ID from [regions.ts](../src/game/regions.ts). |
| `AURELIA_REGIONS` | JSON object mapping region IDs to their public HTTPS origins, without paths or trailing slashes. Plain HTTP is accepted for loopback development. |
| `AURELIA_RELEASE` | Build identifier returned by `/health`. |

See [WebSockets and idle timeouts on Compute](https://www.prisma.io/docs/compute/request-timeout#run-a-websocket-server). The game sends lobby state at least every five seconds, and clients measure round trips every four seconds.

## Verify the deployment

[The verification script](../scripts/verify-regions.ts) accepts the URL of a standalone game or any regional lobby. It checks HTTP health and directory consistency, opens a read-only spectator socket on each service and confirms the seat response and ping/pong. It needs no service token and starts no matches by default.

Replace the URL below with the URL printed by your deploy to check your own game.

```sh
bun run verify https://dkzii8clwuf89o6to882ramh.fra.prisma.build
```

For an end-to-end match test, run `bun run regions` first. In another terminal, target your **empty local rooms**.

```sh
bun run verify http://127.0.0.1:4010 --battle
```

**`--battle` starts real games.** Use it only on services you control with no other players. It connects two to five commanders per room, starts the battles, joins as a spectator and checks the status from a second region. It verifies that the server ignores spectator orders, compares soldier data at a shared tick, reconnects a commander and tests the result and rematch. It then releases the seats.

The [test suite](../tests/) also covers the one-hour cutoff, camera framing, river crossings, archer protection, retreats, permanent casualties, simultaneous final strikes and audio timing. Run `bun run balance` for twelve accelerated scenarios across two to five armies.
