import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { regionIds, type Region } from '../src/game/regions'
import { origins } from '../src/directory'

const [command = 'build', target] = Bun.argv.slice(2)
const token = process.env.PRISMA_SERVICE_TOKEN
if (import.meta.main && command !== 'single') delete process.env.PRISMA_SERVICE_TOKEN

type Service = {
  id: string
  logicalId: string
  projectId: string
  region: { id: string }
  latestDeploymentId: string | null
  appEndpointDomain: string
}
type Deployment = { id: string; status: string; previewDomain?: string }

async function compile(path: string, target: 'bun' | 'browser') {
  const result = await Bun.build({
    entrypoints: [path],
    target,
    minify: target === 'browser',
    env: 'disable',
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  if (!result.success || result.outputs.length !== 1) throw Error('Could not bundle ' + path)
  return new Uint8Array(await result.outputs[0].arrayBuffer())
}

async function gameFiles() {
  // Deliberately package only browser assets and the two compiled entrypoints.
  const files: Record<string, Uint8Array> = {
    'src/server.js': await compile('src/server.ts', 'bun'),
    'public/game.js': await compile('src/client/main.ts', 'browser'),
  }
  const assets = new Bun.Glob('public/**/*')
  for (const path of [...assets.scanSync({ onlyFiles: true })].sort()) {
    if (
      !/^public\/(?:index\.html|style\.css|icon\.svg|art\/[\w-]+\.webp|audio\/[\w-]+\.(?:mp3|wav)|fonts\/[\w-]+\.(?:woff2|txt))$/.test(
        path
      )
    )
      continue
    files[path] = new Uint8Array(await Bun.file(path).arrayBuffer())
  }
  for (const key of ['index.html', 'style.css', 'art/aurelia.webp', 'fonts/cinzel.woff2', 'audio/blade.wav']) {
    if (!files['public/' + key]) throw Error('Missing ' + key)
  }
  return files
}

// Three.js is a browser dependency. Bundling before the CLI traces the server
// keeps the entire client available without shipping local tools or caches.
export async function stageSingleRegion(dir: string) {
  const files = await gameFiles()
  for (const [path, data] of Object.entries(files)) await Bun.write(join(dir, path), data)
  await Bun.write(
    join(dir, 'package.json'),
    JSON.stringify({
      name: 'aurelia-solo',
      private: true,
      type: 'module',
      packageManager: 'bun@1.5.0',
      scripts: { start: 'bun src/server.js' },
    })
  )
}

async function deploySingleRegion() {
  const dir = await mkdtemp(join(tmpdir(), 'aurelia-'))
  try {
    await stageSingleRegion(dir)
    const cli = Bun.spawn([process.execPath, 'x', 'prisma@8.0.1', 'deploy', ...Bun.argv.slice(3)], {
      cwd: dir,
      env: { ...process.env, PRISMA_REGION: process.env.PRISMA_REGION || 'eu-central-1' },
      stdin: 'inherit',
      stdout: 'inherit',
      stderr: 'inherit',
    })
    process.exitCode = await cli.exited
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

async function build() {
  const files: Record<string, Uint8Array> = {
    'compute.manifest.json': new TextEncoder().encode(
      JSON.stringify({ manifestVersion: '1', entrypoint: 'bundle/src/server.js' })
    ),
  }
  for (const [path, data] of Object.entries(await gameFiles())) files['bundle/' + path] = data
  const hash = new Bun.CryptoHasher('sha256')
  for (const [path, data] of Object.entries(files)) hash.update(path).update(data)
  const release = hash.digest('hex').slice(0, 12)
  const blob = await new Bun.Archive(files, { compress: 'gzip' }).blob()
  console.log('Aurelia', release, Object.keys(files).length, 'files', blob.size, 'bytes')
  return { blob, release }
}

async function api<T>(path: string, body?: object): Promise<T> {
  if (!token) throw Error('Set PRISMA_SERVICE_TOKEN in the deployment environment')
  const res = await fetch('https://api.prisma.io/v1' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(45000),
  })
  if (!res.ok) throw Error('Compute ' + path + ' returned HTTP ' + res.status)
  if (res.status === 204) return undefined as T
  const result = (await res.json()) as { data: T }
  return result.data
}

async function services() {
  const projectId = process.env.PRISMA_PROJECT_ID?.trim()
  if (!projectId) throw Error('Set PRISMA_PROJECT_ID in the deployment environment')
  const list = await api<Service[]>('/services?projectId=' + encodeURIComponent(projectId) + '&limit=100')
  const found = {} as Record<Region, Service>
  for (const id of regionIds) {
    const matches = list.filter(
      (s) => s.projectId === projectId && s.logicalId === 'aurelia-' + id && s.region.id === id
    )
    if (matches.length !== 1) throw Error('Expected one Aurelia service in ' + id)
    found[id] = matches[0]
  }
  return found
}

function domain(host: string) {
  const u = new URL(host.includes('://') ? host : 'https://' + host)
  if (u.protocol !== 'https:' || !u.hostname.endsWith('.prisma.build')) throw Error('Unexpected Compute domain')
  return u.origin
}

async function healthy(base: string, id: Region, release: string) {
  const until = Date.now() + 100_000
  let last = 'unavailable'
  do {
    try {
      const r = await fetch(base + '/health', { redirect: 'error', signal: AbortSignal.timeout(5500) })
      last = String(r.status)
      if (r.ok) {
        const health = (await r.json()) as { ok: boolean; region: string; release: string; bun: string }
        if (health.ok && health.region === id && health.release === release) return health.bun
        last = 'unexpected release or region'
      }
    } catch {}
    await Bun.sleep(1600)
  } while (Date.now() < until)
  throw Error('Health check failed at ' + base + ' (' + last + ')')
}

async function deploy(
  id: Region,
  s: Service,
  directory: string,
  { blob, release }: Awaited<ReturnType<typeof build>>
) {
  const prefix = '/services/' + s.id
  const base = domain(s.appEndpointDomain)
  const empty = async () => {
    if (!s.latestDeploymentId) return
    const r = await fetch(base + '/api/lobby', { redirect: 'error', signal: AbortSignal.timeout(8000) })
    const status = (await r.json()) as { region: string; stage: string; players: number }
    if (!r.ok || status.region !== id || status.stage !== 'waiting' || status.players !== 0)
      throw Error('Skipping busy or unavailable room in ' + id)
  }
  await empty()
  const d = await api<Deployment & { uploadUrl: string }>(prefix + '/deployments', {
    portMapping: { http: 3000 },
    variables: { AURELIA_REGION: id, AURELIA_REGIONS: directory, AURELIA_RELEASE: release },
  })
  console.log(id, d.id, 'created')
  if (!d.uploadUrl?.startsWith('https://')) throw Error('No secure upload URL')
  // No service credentials on the presigned request. Never print the signed URL.
  const uploaded = await fetch(d.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/gzip' },
    body: blob,
    redirect: 'error',
    signal: AbortSignal.timeout(150000),
  }).catch(() => {
    throw Error('Upload failed for ' + d.id)
  })
  if (!uploaded.ok) throw Error('Upload returned HTTP ' + uploaded.status)
  const path = '/deployments/' + d.id
  const start = await api<{ previewDomain?: string }>(path + '/start', {})
  let active: Deployment
  const deadline = Date.now() + 180_000
  do {
    await Bun.sleep(1600)
    active = await api<Deployment>(path)
    if (['failed', 'error', 'stopped'].includes(active.status) || Date.now() > deadline)
      throw Error(d.id + ' did not start (' + active.status + ')')
  } while (active.status !== 'running')
  try {
    const preview = active.previewDomain ?? start.previewDomain
    if (!preview) throw Error('Missing preview domain for ' + d.id)
    const url = domain(preview)
    console.log(id, 'preview', url)
    await healthy(url, id, release)
    await empty()
  } catch (error) {
    // This revision has never been promoted. Leave the current game in place.
    await api(path + '/stop', {})
    throw error
  }
  await api(prefix + '/promote', { deploymentId: d.id })
  const runtime = await healthy(base, id, release)
  console.log(id, 'live', base, 'Bun', runtime)
  if (s.latestDeploymentId && s.latestDeploymentId !== d.id) {
    const old = '/deployments/' + s.latestDeploymentId
    if ((await api<Deployment>(old)).status === 'running') await api(old + '/stop', {})
  }
}

async function main() {
  if (command === 'single') return deploySingleRegion()
  if (command === 'build') {
    const { blob } = await build()
    await Bun.write('output/aurelia-compute.tar.gz', blob)
    return
  }
  if (command !== 'deploy' || !target || (target !== 'all' && !regionIds.includes(target as Region)))
    throw Error('Use bun run deploy, bun run compute build or bun run compute deploy <region|all>')
  const found = await services()
  const config = JSON.stringify(
    Object.fromEntries(regionIds.map((id) => [id, domain(found[id].appEndpointDomain)]))
  )
  origins(regionIds[0], config)
  const bundle = await build()
  const result = await Promise.allSettled(
    regionIds
      .filter((id) => target === 'all' || target === id)
      .map(async (id) => {
        try {
          await deploy(id, found[id], config, bundle)
        } catch (error) {
          console.error(id, error instanceof Error ? error.message : 'Deployment failed')
          throw error
        }
      })
  )
  if (result.some((r) => r.status === 'rejected')) process.exitCode = 1
}
if (import.meta.main) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : 'Deployment failed')
    process.exitCode = 1
  })
}
