import { expect, test } from 'bun:test'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { stageSingleRegion } from '../scripts/compute'

test('the single-region service starts outside the checkout with a bundled client', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurelia-test-'))
  const port = process.env.PORT
  try {
    await stageSingleRegion(dir)
    expect((await readdir(dir)).sort()).toEqual(['package.json', 'public', 'src'])
    expect(await readdir(join(dir, 'src'))).toEqual(['server.js'])
    const manifest = await Bun.file(join(dir, 'package.json')).json()
    expect(manifest.scripts.start).toBe('bun src/server.js')
    expect(manifest.dependencies).toBeUndefined()

    // The deployed directory has neither the TypeScript client nor node_modules.
    // An attempt to build Three.js at startup would fail here.
    process.env.PORT = '0'
    const { server } = await import(join(dir, 'src/server.js'))
    try {
      const origin = 'http://127.0.0.1:' + server.port
      const lobby = await fetch(origin + '/api/lobby')
      expect(await lobby.json()).toMatchObject({ region: 'local', stage: 'waiting', players: 0 })
      const client = await fetch(origin + '/game.js')
      expect(client.headers.get('content-type')).toContain('javascript')
      const bytes = await client.arrayBuffer()
      expect(bytes.byteLength).toBeGreaterThan(0)
      expect(bytes.byteLength).toBe(Bun.file(join(dir, 'public/game.js')).size)
    } finally {
      server.stop(true)
    }
  } finally {
    if (port === undefined) delete process.env.PORT
    else process.env.PORT = port
    await rm(dir, { recursive: true, force: true })
  }
})
