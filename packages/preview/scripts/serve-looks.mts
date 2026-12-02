/**
 * Serve a directory of specimens the way the engine does.
 *
 *   pnpm --filter @atelier/preview exec tsx scripts/serve-looks.mts out/looks 4399
 *
 * Useful for looking at a set of looks without starting the whole engine, and
 * it exercises the one place the sandbox policy is relaxed.
 */
import { resolve } from 'node:path'
import { servePreview } from '../src/index.js'

const root = resolve(process.argv[2] ?? 'out/looks')
const port = Number(process.argv[3] ?? 4399)

const server = await servePreview({
  root,
  port,
  frameAncestors: ["'self'", 'http://localhost:3000'],
  inlineAllowedFor: (path) => path.startsWith('/looks/'),
})

console.log(`specimens ${server.origin} (serving ${root})`)
process.on('SIGINT', () => void server.close().then(() => process.exit(0)))
