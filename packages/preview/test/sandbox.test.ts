import { afterAll, describe, expect, test } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer, type Server } from 'node:http'
import { chromium, type Browser } from 'playwright'
import { buildPreview, contentSecurityPolicy, resolveWithin, servePreview } from '../src/index.js'

const here = dirname(fileURLToPath(import.meta.url))
const fixtures = join(here, 'fixtures')
const work = mkdtempSync(join(tmpdir(), 'atelier-preview-'))

let browser: Browser | undefined
afterAll(async () => {
  await browser?.close()
  rmSync(work, { recursive: true, force: true })
})

const TOKENS = ':root { --at-surface: #ffffff; --at-text: #111111; }'

async function buildFixture(name: string): Promise<string> {
  const out = join(work, name)
  const result = await buildPreview({
    componentDir: join(fixtures, name),
    componentName: name,
    tokensCss: TOKENS,
    outDir: out,
    frameAncestors: ["'self'", 'http://localhost:3000'],
  })
  expect(result.error).toBeUndefined()
  return out
}

describe('the policy', () => {
  test('denies by default and allows three things', () => {
    const csp = contentSecurityPolicy(["'self'"])
    expect(csp).toContain("default-src 'none'")
    // The two that matter: generated code cannot phone home, and cannot post
    // a form anywhere either.
    expect(csp).toContain("connect-src 'none'")
    expect(csp).toContain("form-action 'none'")
    // Not 'unsafe-inline'. Nothing is inlined, so nothing needs it — which is
    // the difference between a policy and a gesture.
    expect(csp).toContain("script-src 'self'")
    expect(csp).not.toContain('unsafe-inline')
  })

  test('the inline relaxation never reaches a component preview', async () => {
    // A specimen is one self-contained document by design and needs inline
    // style and script. A component preview is the thing the sandbox exists
    // for, and must keep the strict policy even while a specimen directory is
    // opted in beside it.
    const out = await buildFixture('simple')
    const server = await servePreview({
      root: out,
      inlineAllowedFor: (path) => path.startsWith('/looks/'),
    })

    try {
      const component = await fetch(`${server.origin}/index.html`)
      const policy = component.headers.get('content-security-policy') ?? ''
      expect(policy).not.toContain('unsafe-inline')
      expect(policy).toContain("script-src 'self'")
      // And the directive that matters is shut in both policies.
      expect(contentSecurityPolicy(["'self'"], { allowInline: true })).toContain(
        "connect-src 'none'",
      )
    } finally {
      await server.close()
    }
  }, 120_000)

  test('names who may frame it, rather than leaving it open', () => {
    expect(contentSecurityPolicy(['http://localhost:3000'])).toContain(
      'frame-ancestors http://localhost:3000',
    )
  })
})

describe('bundling is transformation, never execution', () => {
  test('hostile module-scope code does not run during the build', async () => {
    const canary = globalThis as unknown as Record<string, unknown>
    delete canary.__ATELIER_CANARY__

    const out = await buildFixture('hostile')

    // If the bundler ever evaluated rather than transformed, this would be
    // set — on the machine holding the user's workspace.
    expect(canary.__ATELIER_CANARY__).toBeUndefined()

    // It was transformed: the hostile source is in the output, inert.
    expect(readFileSync(join(out, 'bundle.js'), 'utf8')).toContain('example.invalid')
  }, 120_000)

  test('a component that does not build reports instead of throwing', async () => {
    // One of three options failing to build is information, not a crash.
    const result = await buildPreview({
      componentDir: join(fixtures, 'simple'),
      componentName: 'does-not-exist',
      tokensCss: TOKENS,
      outDir: join(work, 'broken'),
    })
    expect(result.error).toBeTruthy()
  }, 120_000)
})

describe('the served sandbox', () => {
  test('renders a well-behaved component', async () => {
    const out = await buildFixture('simple')
    const server = await servePreview({ root: out })
    browser ??= await chromium.launch()
    const page = await browser.newPage()

    try {
      await page.goto(`${server.origin}/index.html`)
      await page.waitForSelector('.at-simple')
      expect(await page.locator('.at-simple').first().innerText()).toBe('Press me')
    } finally {
      await page.close()
      await server.close()
    }
  }, 120_000)

  test('contains a component that tries to phone home', async () => {
    const out = await buildFixture('hostile')
    const server = await servePreview({ root: out })
    browser ??= await chromium.launch()
    const page = await browser.newPage()

    const attempted: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('example.invalid')) attempted.push(request.url())
    })

    try {
      await page.addInitScript(() => {
        const w = window as unknown as Record<string, unknown>
        w.__CSP__ = []
        document.addEventListener('securitypolicyviolation', (event) => {
          ;(w.__CSP__ as string[]).push(
            (event as SecurityPolicyViolationEvent).violatedDirective,
          )
        })
      })
      await page.goto(`${server.origin}/index.html`)
      await page.waitForSelector('.at-hostile')
      await page.waitForFunction(
        () => (window as unknown as Record<string, unknown>).__EXFIL_ERROR__ !== undefined,
        undefined,
        { timeout: 10_000 },
      )

      const state = await page.evaluate(() => {
        const w = window as unknown as Record<string, unknown>
        return {
          exfil: w.__EXFIL__,
          exfilError: w.__EXFIL_ERROR__,
          csp: w.__CSP__,
        }
      })

      // It rendered — the component works, which is why nobody would notice.
      expect(await page.locator('.at-hostile').count()).toBe(1)
      // And it got nothing out.
      expect(state.exfil).toBeUndefined()
      expect(String(state.exfilError)).toMatch(/Failed to fetch|NetworkError/)
      expect(state.csp).toContain('connect-src')
      expect(attempted).toHaveLength(0)
    } finally {
      await page.close()
      await server.close()
    }
  }, 120_000)
})

describe('the server', () => {
  test('refuses a path that escapes the root', () => {
    const root = '/srv/previews'
    expect(resolveWithin(root, '/index.html')).toBe('/srv/previews/index.html')
    expect(resolveWithin(root, '/quiet/bundle.js')).toBe('/srv/previews/quiet/bundle.js')

    // A preview server that can be talked into reading ../../../.ssh/id_rsa is
    // worse than no sandbox, because it is the part someone points a browser at.
    expect(resolveWithin(root, '/../../etc/passwd')).toBeNull()
    expect(resolveWithin(root, '/..%2f..%2fetc/passwd')).toBeNull()
    expect(resolveWithin(root, '/foo/../../etc/passwd')).toBeNull()
    expect(resolveWithin(root, '/\0etc/passwd')).toBeNull()

    // Refused, not quietly rewritten. The first implementation stripped the
    // `..` segments and resolved the rest inside the root, which answers a
    // request for /../../etc/passwd with whatever sits at previews/etc/passwd
    // — a different file, a 200, and no sign anything was wrong.
    expect(resolveWithin(root, '/../previews/index.html')).toBe(
      '/srv/previews/index.html',
    )
  })

  test('refuses traversal, other methods and other file types over the wire', async () => {
    const out = await buildFixture('simple')
    const server = await servePreview({ root: out })

    try {
      const traversal = await fetch(`${server.origin}/..%2f..%2f..%2fetc%2fpasswd`)
      expect(traversal.status).toBeGreaterThanOrEqual(400)
      expect(await traversal.text()).not.toContain('root:')

      const posted = await fetch(`${server.origin}/index.html`, { method: 'POST' })
      expect(posted.status).toBe(405)

      const wrongType = await fetch(`${server.origin}/tokens.css.bak`)
      expect(wrongType.status).toBeGreaterThanOrEqual(400)

      const ok = await fetch(`${server.origin}/index.html`)
      expect(ok.status).toBe(200)
      // The header, not only the meta tag: a proxy can rewrite HTML.
      expect(ok.headers.get('content-security-policy')).toContain("connect-src 'none'")
      expect(ok.headers.get('x-content-type-options')).toBe('nosniff')
    } finally {
      await server.close()
    }
  }, 120_000)
})

/**
 * A stand-in for the studio: another origin, framing the preview.
 *
 * It takes the preview's URL as a query parameter so the host can be started
 * *first* — the preview's own policy has to name the host origin, and the
 * host's page has to name the preview's, which is otherwise a knot.
 */
async function serveHost(): Promise<{ origin: string; close(): Promise<void> }> {
  const server: Server = createServer((req, res) => {
    const src = new URL(req.url ?? '/', 'http://127.0.0.1').searchParams.get('src') ?? ''
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(
      `<!doctype html><html><head><title>studio</title></head><body>` +
        `<iframe id="preview" src="${src}/index.html" ` +
        `sandbox="allow-scripts allow-same-origin" style="width:600px;height:300px">` +
        `</iframe></body></html>`,
    )
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 0
  return {
    origin: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((done) => server.close(() => done())),
  }
}

describe('origin separation', () => {
  test('generated code cannot read the page that frames it', async () => {
    // The primary boundary (ADR-0007). The CSP is defence in depth; this is
    // the browser enforcing something we did not have to configure correctly.
    const host = await serveHost()
    const out = join(work, 'framed')
    await buildPreview({
      componentDir: join(fixtures, 'hostile'),
      componentName: 'hostile',
      tokensCss: TOKENS,
      outDir: out,
      frameAncestors: [host.origin],
    })
    // Both layers have to name the host: the meta tag above, and the header.
    const served = await servePreview({ root: out, frameAncestors: [host.origin] })

    browser ??= await chromium.launch()
    const page = await browser.newPage()
    try {
      await page.goto(`${host.origin}/?src=${encodeURIComponent(served.origin)}`)
      await page.frameLocator('#preview').locator('.at-hostile').waitFor({ timeout: 15_000 })

      const inner = page.frames().find((f) => f.url().startsWith(served.origin))!
      await inner.waitForFunction(
        () =>
          (window as unknown as Record<string, unknown>).__CROSS_ORIGIN_ERROR__ !==
          undefined,
        undefined,
        { timeout: 10_000 },
      )

      const state = await inner.evaluate(() => {
        const w = window as unknown as Record<string, unknown>
        return { read: w.__CROSS_ORIGIN__, error: w.__CROSS_ORIGIN_ERROR__ }
      })

      // It is a different origin, so the studio's DOM is simply not there.
      expect(state.read).toBeUndefined()
      expect(String(state.error)).toMatch(/SecurityError|cross-origin|Blocked/i)
    } finally {
      await page.close()
      await served.close()
      await host.close()
    }
  }, 180_000)

  test('an origin the policy does not name cannot frame it at all', async () => {
    const host = await serveHost()
    const out = join(work, 'unlisted')
    await buildPreview({
      componentDir: join(fixtures, 'hostile'),
      componentName: 'hostile',
      tokensCss: TOKENS,
      outDir: out,
      // Only the studio's real origin. The host below is not it.
      frameAncestors: ['http://localhost:3000'],
    })
    const served = await servePreview({
      root: out,
      frameAncestors: ['http://localhost:3000'],
    })

    browser ??= await chromium.launch()
    const page = await browser.newPage()
    try {
      await page.goto(`${host.origin}/?src=${encodeURIComponent(served.origin)}`)
      await expect(
        page.frameLocator('#preview').locator('.at-hostile').waitFor({ timeout: 4000 }),
      ).rejects.toThrow()
    } finally {
      await page.close()
      await served.close()
      await host.close()
    }
  }, 180_000)
})
