/**
 * The engine process: the pass API, and the sandbox the previews are served
 * from.
 *
 * Two listeners, two ports, on purpose. The preview origin must not be the
 * studio's and must not be the API's — generated code is served from it, and
 * an origin that also answers `/runs` is an origin that generated code can ask
 * to start a pass (ADR-0007).
 *
 *   pnpm --filter @atelier/engine dev
 */
// Side effect: loads apps/engine/.env before anything reads process.env.
import './env.js'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { servePreview } from '@atelier/preview'
import { createEngine } from './mastra/index.js'
import { workspaceRoot } from './paths.js'
import { startEngineServer } from './server.js'

// Paths in a pass — the charter, the output package — are the user's, and
// they are relative to their workspace, not to wherever this process happens
// to have been launched from. Anchoring once here beats threading a root
// through every path in the pipeline.
//
// Always, not only when ATELIER_WORKSPACE_ROOT is set. Leaving it to the
// working directory meant `pnpm --filter @atelier/engine dev` served
// `apps/engine/out/system`, which nothing has ever written — so the engine
// answered happily about an empty or stale library while the real one sat
// one directory up. `paths.ts` has the whole story.
process.chdir(workspaceRoot())

const studioOrigin = process.env.ATELIER_STUDIO_ORIGIN ?? 'http://localhost:3000'
const apiPort = Number(process.env.ATELIER_ENGINE_PORT ?? 4111)
const previewPort = Number(process.env.ATELIER_PREVIEW_PORT ?? 4312)
const artefactRoot = resolve(process.env.ATELIER_ARTEFACT_ROOT ?? 'out/runs')

mkdirSync(artefactRoot, { recursive: true })

const mastra = createEngine()
const systemDir = resolve(process.env.ATELIER_SYSTEM_DIR ?? 'out/system')
const memoryPath = resolve(process.env.ATELIER_MEMORY ?? 'out/memory.json')
const previewOrigin = `http://127.0.0.1:${previewPort}`

const api = await startEngineServer({
  mastra,
  port: apiPort,
  studioOrigin,
  systemDir,
  artefactRoot,
  previewOrigin,
  memoryPath,
})
const previews = await servePreview({
  root: artefactRoot,
  port: previewPort,
  frameAncestors: [studioOrigin],
  // Specimens only. They are one self-contained document by design — the
  // right shape for `atelier specimen --out specimen.html` — so they need
  // inline style and script. A component preview must never match this.
  inlineAllowedFor: (path) => path.startsWith('/looks/'),
})

console.log(`engine   ${api.origin}`)
console.log(`previews ${previews.origin}  (serving ${artefactRoot})`)
console.log(`system   ${systemDir}`)
console.log(`memory   ${memoryPath}`)
console.log(`studio   ${studioOrigin}`)

const stop = async () => {
  await Promise.all([api.close(), previews.close()])
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
