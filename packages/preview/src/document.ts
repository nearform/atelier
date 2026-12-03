/**
 * The sandbox document.
 *
 * Origin separation is the real boundary — the browser enforces it and it does
 * not depend on us writing a header correctly. This CSP is defence in depth,
 * and it is written as a deny-list-of-nothing: `default-src 'none'` and then
 * the three things that are actually needed.
 *
 * Nothing is inlined. Scripts and styles are separate files served by
 * `servePreview`, so `script-src` and `style-src` are `'self'` rather than
 * `'unsafe-inline'` — which is the difference between a policy and a gesture.
 */

import { SCHEME_ATTRIBUTE } from '@atelier/contracts'

export type DocumentOptions = {
  title: string
  /** Who may frame this. The studio's origin, and nothing else. */
  frameAncestors: string[]
}

export type PolicyOptions = {
  /**
   * Allow inline `<style>`, `<script>` and `style=` attributes.
   *
   * **Only for a specimen**, which is a document this repo's own compiler
   * produced from a verified charter — no generated component code is in it,
   * and the only user-controlled text is escaped on the way in. A component
   * preview never gets this, because a component preview is the thing the
   * sandbox exists for.
   *
   * What stays shut either way is the part that matters: `connect-src 'none'`
   * and `form-action 'none'`. Even if something did execute here, it is on an
   * origin with no network, no storage worth having, and no access to the
   * studio.
   */
  allowInline?: boolean
}

export function contentSecurityPolicy(
  frameAncestors: string[],
  options: PolicyOptions = {},
): string {
  const inline = options.allowInline ? " 'unsafe-inline'" : ''
  return [
    "default-src 'none'",
    `script-src 'self'${inline}`,
    `style-src 'self'${inline}`,
    // Inline SVG data URIs are how component glyphs travel. No remote images.
    'img-src data:',
    "font-src 'self'",
    // The two that matter most: generated code cannot phone home, and cannot
    // post a form anywhere either.
    "connect-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
    "object-src 'none'",
    `frame-ancestors ${frameAncestors.join(' ')}`,
  ].join('; ')
}

export const BOOTSTRAP = `
const post = (message) => parent.postMessage(message, '*')
// The body's box, not documentElement's scrollHeight: the latter is floored
// by the viewport, so a frame sized to a tall story never reports a shorter
// one and the host's height only ever ratchets up.
const height = () => Math.ceil(document.body.getBoundingClientRect().height)

window.addEventListener('error', (event) => {
  post({ type: 'error', message: String(event.message).slice(0, 2000) })
})
window.addEventListener('unhandledrejection', (event) => {
  post({ type: 'error', message: String(event.reason).slice(0, 2000) })
})

window.addEventListener('message', (event) => {
  // The studio is the only sender worth hearing, and only for two things.
  const data = event.data
  if (!data || typeof data !== 'object') return
  if (data.type === 'set-scheme' && (data.scheme === 'light' || data.scheme === 'dark')) {
    document.documentElement.setAttribute('${SCHEME_ATTRIBUTE}', data.scheme)
    document.documentElement.style.colorScheme = data.scheme
    post({ type: 'resize', height: height() })
  }
  if (data.type === 'set-story' && typeof data.story === 'string' && window.__render) {
    window.__render(data.story)
    post({ type: 'resize', height: height() })
  }
})

const announce = () =>
  post({ type: 'ready', height: height(), stories: window.__storyIds ?? [] })
if (document.readyState === 'complete') announce()
else window.addEventListener('load', announce)
new ResizeObserver(() => post({ type: 'resize', height: height() }))
  .observe(document.body)
`.trim()

export function previewDocument(opts: DocumentOptions): string {
  return `<!doctype html>
<html lang="en" ${SCHEME_ATTRIBUTE}="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(opts.frameAncestors)}">
<title>${opts.title}</title>
<link rel="stylesheet" href="./tokens.css">
<link rel="stylesheet" href="./component.css">
<link rel="stylesheet" href="./sandbox.css">
</head>
<body>
<div id="mount"></div>
<script src="./bundle.js"></script>
<script src="./bootstrap.js"></script>
</body>
</html>
`
}

/** The sandbox's own chrome. Deliberately almost nothing. */
export const SANDBOX_CSS = `
:root { color-scheme: light; }
:root[${SCHEME_ATTRIBUTE}="dark"] { color-scheme: dark; }
body {
  margin: 0;
  padding: var(--at-pad-card, 16px);
  background: var(--at-surface, #fff);
  color: var(--at-text, #111);
  font-family: var(--at-font-body, system-ui, sans-serif);
}
#mount { display: inline-flex; flex-wrap: wrap; gap: var(--at-gap-loose, 16px); align-items: center; }
`.trim()
