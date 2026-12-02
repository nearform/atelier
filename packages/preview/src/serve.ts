/**
 * A static server for the preview origin.
 *
 * Deliberately not an express app. It serves a handful of files from one
 * directory, and the only interesting things about it are what it refuses:
 * any path that escapes the root, any method but GET, and any request for a
 * file type that is not part of a preview.
 *
 * It runs on its own port so the sandbox is a different origin from the
 * studio. That separation is the actual security boundary (ADR-0007); the
 * headers below are the second layer.
 */
import { createServer, type Server } from 'node:http'
import { createReadStream, statSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { contentSecurityPolicy } from './document.js'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}

export type ServeOptions = {
  /** The directory holding one or more built previews. */
  root: string
  /** 0 asks the OS for a free port, which is what tests want. */
  port?: number
  frameAncestors?: string[]
  /**
   * Which served paths may use inline style and script.
   *
   * Specimens need it — they are one self-contained document by design, and
   * that design is right for `atelier specimen --out specimen.html`, which
   * produces a file someone opens or emails. Component previews must never
   * match this, so the default matches nothing and the engine opts specimen
   * directories in explicitly.
   */
  inlineAllowedFor?: (servedPath: string) => boolean
}

export type PreviewServer = {
  server: Server
  port: number
  origin: string
  close(): Promise<void>
}

/**
 * Resolve a request path inside the root, or return null.
 *
 * `..` is the whole point. A preview server that can be talked into reading
 * `../../../.ssh/id_rsa` is worse than no sandbox at all, because it is the
 * part of the system someone is explicitly pointing a browser at.
 */
export function resolveWithin(root: string, urlPath: string): string | null {
  const decoded = (() => {
    try {
      return decodeURIComponent(urlPath)
    } catch {
      return null
    }
  })()
  if (decoded === null || decoded.includes('\0')) return null

  // Treat the URL path as RELATIVE to the root, then resolve and check
  // containment.
  //
  // Two things here were wrong in the first version, and both were quiet.
  // Stripping the `..` segments by hand turns `/../../etc/passwd` into
  // `etc/passwd` and answers with whatever sits at that path inside the root
  // — a different file from the one asked for, served with a 200. And
  // `normalize` does the same thing on its own, because `/..` on an absolute
  // path is just `/`. Dropping the leading slash first is what makes the
  // `..` survive long enough to fail the containment check, which is the
  // behaviour wanted: refuse, rather than silently serve something else.
  const full = resolve(root, decoded.replace(/^\/+/, ''))
  const bounded = resolve(root)
  if (full !== bounded && !full.startsWith(bounded + sep)) return null
  return full
}

export async function servePreview(opts: ServeOptions): Promise<PreviewServer> {
  const root = resolve(opts.root)
  const ancestors = opts.frameAncestors ?? ["'self'", 'http://localhost:3000']
  const strict = contentSecurityPolicy(ancestors)
  const relaxed = contentSecurityPolicy(ancestors, { allowInline: true })
  const inlineAllowed = opts.inlineAllowedFor ?? (() => false)

  const server = createServer((req, res) => {
    const deny = (code: number, message: string) => {
      res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' })
      res.end(message)
    }

    if (req.method !== 'GET') return deny(405, 'Only GET.')

    const path = (req.url ?? '/').split('?')[0] ?? '/'
    const target = resolveWithin(root, path === '/' ? '/index.html' : path)
    if (!target) return deny(403, 'Outside the preview root.')

    const file = (() => {
      try {
        const stat = statSync(target)
        return stat.isDirectory() ? join(target, 'index.html') : target
      } catch {
        return null
      }
    })()
    if (!file) return deny(404, 'No such preview.')

    const type = TYPES[extname(file)]
    if (!type) return deny(415, 'Not a preview file type.')

    res.writeHead(200, {
      'content-type': type,
      // Decided per path, and the strict one is the default. A component
      // preview that silently picked up the specimen policy would be the
      // whole sandbox quietly switched off.
      // The document carries the CSP in a meta tag too; a header is the one a
      // proxy cannot strip by rewriting the HTML.
      'content-security-policy': inlineAllowed(path) ? relaxed : strict,
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store',
      // Generated code is not something anyone else should be embedding.
      'cross-origin-resource-policy': 'same-site',
    })
    createReadStream(file).pipe(res)
  })

  await new Promise<void>((done) => server.listen(opts.port ?? 0, '127.0.0.1', done))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 0

  return {
    server,
    port,
    origin: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((done) => server.close(() => done())),
  }
}
