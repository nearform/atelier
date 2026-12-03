/**
 * Reading the generated system back out, over HTTP.
 *
 * The library view turns the engine into a file server for one directory, and
 * a file server is the one thing in this repository with a history: the
 * preview origin's containment bug was found by a test rather than by being
 * careful, and this is the same bug in a new place. So the traversal cases are
 * the point of this file, and the happy path is the smaller half.
 */
import { afterAll, describe, expect, test } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createEngine } from '../src/mastra/index.js'
import { startEngineServer } from '../src/server.js'
import { readComponentFile, readSystem, within } from '../src/system.js'

const root = mkdtempSync(join(tmpdir(), 'atelier-system-'))
const systemDir = join(root, 'system')

// A package with one component, and a secret next to it that nothing should
// be able to reach from a component path.
mkdirSync(join(systemDir, 'src', 'button'), { recursive: true })
writeFileSync(join(systemDir, 'package.json'), JSON.stringify({ name: '@test/ui' }))
writeFileSync(join(root, 'secret.json'), JSON.stringify({ key: 'sk-not-really' }))
writeFileSync(join(systemDir, 'src', 'button', 'react.tsx'), 'export const Button = () => null\n')
writeFileSync(join(systemDir, 'src', 'button', 'button.css'), '.at-button { color: red }\n')
writeFileSync(join(systemDir, 'src', 'button', 'logo.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))
writeFileSync(
  join(systemDir, 'src', 'button', 'meta.json'),
  JSON.stringify({
    brief: 'Button: primary',
    ariaPattern: 'button',
    variants: ['primary'],
    states: ['hover'],
    tokens: ['--at-button-bg', '--at-button-fg'],
    verified: { typecheck: true, rendered: true, behaviour: 'button' },
  }),
)

const engine = createEngine(`file:${join(root, 'db', 'atelier.db')}`)
const server = await startEngineServer({
  mastra: engine,
  studioOrigin: 'http://localhost:3000',
  systemDir,
})

afterAll(async () => {
  await server.close()
  rmSync(root, { recursive: true, force: true })
})

const get = (path: string) => fetch(`${server.origin}${path}`)

describe('reading the system', () => {
  test('lists the package and its components', async () => {
    const body = await get('/system').then((r) => r.json())
    expect(body.packageName).toBe('@test/ui')
    expect(body.components.map((c: { name: string }) => c.name)).toEqual(['button'])
    expect(body.components[0].displayName).toBe('Button')
    expect(body.components[0].tokenCount).toBe(2)
    expect(body.components[0].files).toContain('react.tsx')
  })

  test('a directory without meta.json is not a component', () => {
    mkdirSync(join(systemDir, 'src', 'not-a-component'), { recursive: true })
    expect(readSystem(systemDir).components.map((c) => c.name)).toEqual(['button'])
    rmSync(join(systemDir, 'src', 'not-a-component'), { recursive: true })
  })

  test('serves a file from a component', async () => {
    const body = await get('/system/button/file?path=react.tsx').then((r) => r.json())
    expect(body.language).toBe('tsx')
    expect(body.contents).toContain('export const Button')
    expect(body.bytes).toBe(Buffer.byteLength(body.contents))
  })

  test('404s an unknown component and an unknown file', async () => {
    expect((await get('/system/nope')).status).toBe(404)
    expect((await get('/system/button/file?path=nope.ts')).status).toBe(404)
  })

  test('400s a file request with no path', async () => {
    expect((await get('/system/button/file')).status).toBe(400)
  })
})

describe('containment', () => {
  // Each of these is a real shape of attempt, not a variation on one.
  const escapes = [
    '../../../secret.json',
    '..%2F..%2F..%2Fsecret.json',
    '....//....//secret.json',
    '/etc/passwd',
    'src/button/../../../secret.json',
  ]

  test.each(escapes)('refuses %s', async (path) => {
    const response = await get(`/system/button/file?path=${encodeURIComponent(path)}`)
    expect(response.status).toBe(404)
    expect(await response.text()).not.toContain('sk-not-really')
  })

  test('a component name cannot leave src/ — the route rejects it first', async () => {
    expect((await get('/system/..%2F..')).status).toBe(404)
    expect((await get('/system/../../package.json')).status).toBe(404)
  })

  test('within() is the containment, and it is testable on its own', () => {
    expect(within('/a/b', 'c.ts')).toBe('/a/b/c.ts')
    expect(within('/a/b', '/c.ts')).toBe('/a/b/c.ts') // leading slash is stripped, not honoured
    expect(within('/a/b', '../c.ts')).toBeNull()
    expect(within('/a/b', 'c\0.ts')).toBeNull()
    // A sibling whose name merely starts with the root is not inside it.
    expect(within('/a/b', '../bc/d.ts')).toBeNull()
  })

  test('refuses a file that is not text', () => {
    expect(readComponentFile(systemDir, 'button', 'logo.png')).toBeNull()
    expect(readComponentFile(systemDir, 'button', 'button.css')).not.toBeNull()
  })
})
