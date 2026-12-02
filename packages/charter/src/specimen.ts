/**
 * The specimen page.
 *
 * A charter shown as JSON cannot be judged. Shown as real headings, real body
 * copy at the real measure, a real form field and a real table row, it can be
 * judged in seconds — which is the entire mechanism of the system pass.
 *
 * The page is built from tier-2 tokens only, so it is also a live check that
 * the semantic layer is complete enough to build with.
 */
import type { Compiled } from './compile.js'
import { emitCss } from './css.js'

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function swatchRow(name: string, hexes: string[]): string {
  const cells = hexes
    .map((hex, i) =>
      `<div class="swatch" style="background:${hex}" title="${name} ${i + 1} · ${hex}">
         <span>${i + 1}</span></div>`,
    )
    .join('')
  return `<div class="ramp"><div class="ramp-name">${escape(name)}</div><div class="ramp-steps">${cells}</div></div>`
}

export function emitSpecimen(compiled: Compiled): string {
  const { charter } = compiled
  const tokens = emitCss(compiled)

  const failures = compiled.contrast.filter((c) => !c.passes)
  const verdict = failures.length
    ? `<p class="verdict bad">${failures.length} of ${compiled.contrast.length} contrast pairs fail.</p>`
    : `<p class="verdict good">All ${compiled.contrast.length} contrast pairs pass. ${compiled.problems.length} structural problems.</p>`

  const ramps = Object.entries(compiled.ramps.light ?? {})
    .map(([name, ramp]) =>
      swatchRow(
        name,
        ramp.map((_, i) => compiled.tier1ColorByScheme.light![`--at-${name}-${i + 1}`]!.hex!),
      ),
    )
    .join('\n')

  const contrastRows = compiled.contrast
    .map(
      (c) => `<tr class="${c.passes ? '' : 'fail'}">
        <td>${escape(c.pair)}</td>
        <td class="num">${c.ratio}:1</td>
        <td class="num">${c.required}:1</td>
        <td>${c.passes ? 'pass' : 'FAIL'}</td>
      </tr>`,
    )
    .join('\n')

  return `<!doctype html>
<html lang="en" data-scheme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(charter.name)} — specimen</title>
<style>
${tokens}

/* The specimen's own styles. Tier-2 tokens only — if something cannot be
   built from them, the semantic layer has a gap worth knowing about. */
*, *::before, *::after { box-sizing: border-box; }
body {
  margin: 0;
  padding: var(--at-gap-section);
  background: var(--at-surface);
  color: var(--at-text);
  font-family: var(--at-font-body);
  font-size: var(--at-type-body);
  line-height: var(--at-leading-body);
  font-weight: var(--at-weight-body);
}
main { max-width: 68rem; margin: 0 auto; }
section { margin-block: var(--at-gap-section); }
h1, h2, h3 { line-height: var(--at-leading-heading); font-weight: var(--at-weight-heading);
  margin-block: var(--at-gap-loose) var(--at-gap); text-wrap: balance; }
h1 { font-size: var(--at-type-h1); }
h2 { font-size: var(--at-type-h2); }
h3 { font-size: var(--at-type-h3); }
p { max-width: var(--at-measure); text-wrap: pretty; }
.muted { color: var(--at-text-muted); }
.subtle { color: var(--at-text-subtle); }
.caption { font-size: var(--at-type-caption); color: var(--at-text-muted); }
code, .mono { font-family: var(--at-font-mono); }

.bar { display: flex; gap: var(--at-gap); align-items: center; flex-wrap: wrap;
  margin-bottom: var(--at-gap-loose); }
.rule { border: 0; border-top: 1px solid var(--at-border-subtle); margin-block: var(--at-gap-section); }

button { font: inherit; color: inherit; cursor: pointer;
  min-height: var(--at-target-min);
  padding: var(--at-pad-control-y) var(--at-pad-control-x);
  border-radius: var(--at-radius-control);
  line-height: var(--at-leading-control);
  border: 1px solid transparent;
  transition: background var(--at-duration-fast) var(--at-ease-standard); }
button:focus-visible { outline: 2px solid var(--at-focus-ring); outline-offset: 2px; }
.solid { background: var(--at-brand-solid); color: var(--at-brand-text-on-solid); }
.solid:hover { background: var(--at-brand-solid-hover); }
.outline { background: var(--at-surface); border-color: var(--at-border-strong); }
.outline:hover { background: var(--at-surface-hover); }
.ghost { background: transparent; color: var(--at-brand-text); }
.ghost:hover { background: var(--at-brand-surface); }
.danger { background: var(--at-critical-solid); color: var(--at-critical-text-on-solid); }
button[disabled] { background: var(--at-surface-sunken); color: var(--at-text-subtle);
  border-color: var(--at-border-subtle); cursor: not-allowed; }

label { display: block; font-weight: var(--at-weight-emphasis); margin-bottom: var(--at-gap-tight); }
input { font: inherit; width: 100%; max-width: 22rem; color: inherit;
  min-height: var(--at-target-min);
  padding: var(--at-pad-control-y) var(--at-pad-control-x);
  background: var(--at-surface);
  border: 1px solid var(--at-border);
  border-radius: var(--at-radius-control); }
input:focus-visible { outline: 2px solid var(--at-focus-ring); outline-offset: 1px; border-color: var(--at-focus-ring); }
input[aria-invalid="true"] { border-color: var(--at-critical-solid); }
.field-error { color: var(--at-critical-text); font-size: var(--at-type-caption);
  margin-top: var(--at-gap-tight); }

.card { background: var(--at-surface-raised); border: 1px solid var(--at-border-subtle);
  border-radius: var(--at-radius-card); padding: var(--at-pad-card); max-width: 24rem; }

table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th, td { text-align: left; padding: var(--at-pad-control-y) var(--at-pad-control-x);
  border-bottom: 1px solid var(--at-border-subtle); }
th { font-weight: var(--at-weight-emphasis); color: var(--at-text-muted);
  font-size: var(--at-type-caption); }
tbody tr:hover { background: var(--at-surface-hover); }
td.num, th.num { text-align: right; font-family: var(--at-font-mono); }

.ramp { display: grid; grid-template-columns: 7rem 1fr; gap: var(--at-gap);
  align-items: center; margin-bottom: var(--at-gap-tight); }
.ramp-name { font-family: var(--at-font-mono); font-size: var(--at-type-caption); }
.ramp-steps { display: grid; grid-template-columns: repeat(12, 1fr); gap: 2px; }
.swatch { aspect-ratio: 1; border-radius: var(--at-radius-control);
  display: grid; place-items: center; font-size: var(--at-type-caption); }
.swatch span { color: var(--at-text); mix-blend-mode: difference; opacity: .55; }

.verdict { padding: var(--at-pad-control-y) var(--at-pad-control-x);
  border-radius: var(--at-radius-control); display: inline-block; }
.verdict.good { background: var(--at-positive-surface); color: var(--at-positive-text); }
.verdict.bad { background: var(--at-critical-surface); color: var(--at-critical-text); }
tr.fail td { color: var(--at-critical-text); }

.scheme-toggle { margin-left: auto; }
.pill { display: inline-block; padding: var(--at-gap-tight) var(--at-gap);
  border-radius: var(--at-radius-full); background: var(--at-brand-surface);
  color: var(--at-brand-text); font-size: var(--at-type-caption); }
</style>
</head>
<body>
<main>
  <div class="bar">
    <h1 style="margin:0">${escape(charter.name)}</h1>
    <span class="pill">charter v${charter.version}</span>
    <button class="outline scheme-toggle" id="scheme">Dark</button>
  </div>
  <p class="muted">${escape(charter.intent.voice)}</p>
  ${verdict}

  <hr class="rule">

  <section>
    <h2>Type</h2>
    <p class="caption">Scale ratio ${charter.typography.scale.ratio}, base ${charter.typography.baseSize}px, measure ${charter.typography.measure.max}ch.</p>
    <h1>A heading that sets the page</h1>
    <h2>A section heading</h2>
    <h3>A subsection heading</h3>
    <p>Body copy at the charter's real measure, so the line length can be
      judged rather than imagined. The quick brown fox jumps over the lazy dog,
      and a reasonable paragraph runs long enough to wrap at least twice before
      anyone can tell whether the leading is right.</p>
    <p class="muted">Muted body text, for secondary information that should
      still be comfortably readable.</p>
    <p class="subtle">Subtle text — the lightest tone that still clears the
      contrast constraint.</p>
    <p class="caption">Caption text. Never used for body copy.</p>
  </section>

  <section>
    <h2>Controls</h2>
    <div class="bar">
      <button class="solid">Primary action</button>
      <button class="outline">Secondary</button>
      <button class="ghost">Ghost</button>
      <button class="danger">Delete</button>
      <button class="outline" disabled>Disabled</button>
    </div>
    <p class="caption">Tab to a control to see the focus ring — it is distinct from hover by design.</p>
  </section>

  <section>
    <h2>Form</h2>
    <div class="bar" style="align-items:flex-start">
      <div>
        <label for="a">Workspace name</label>
        <input id="a" value="Northwind" />
      </div>
      <div>
        <label for="b">Slug</label>
        <input id="b" aria-invalid="true" value="north wind" />
        <div class="field-error">Slugs cannot contain spaces.</div>
      </div>
    </div>
  </section>

  <section>
    <h2>Surfaces</h2>
    <div class="card">
      <h3 style="margin-top:0">A raised card</h3>
      <p style="margin-bottom:0" class="muted">One border, no shadow. Choose the
        edge or the shadow, never both.</p>
    </div>
  </section>

  <section>
    <h2>Data</h2>
    <table>
      <thead><tr><th>Component</th><th>Status</th><th class="num">Score</th></tr></thead>
      <tbody>
        <tr><td>Button</td><td>Accepted</td><td class="num">91</td></tr>
        <tr><td>Combobox</td><td>In review</td><td class="num">83</td></tr>
        <tr><td>Dialog</td><td>Accepted</td><td class="num">88</td></tr>
      </tbody>
    </table>
  </section>

  <hr class="rule">

  <section>
    <h2>Palette</h2>
    <p class="caption">Twelve steps per ramp. Steps that carry a contrast
      requirement were solved against it, not chosen.</p>
    ${ramps}
  </section>

  <section>
    <h2>Contrast verification</h2>
    <table>
      <thead><tr><th>Pair</th><th class="num">Measured</th><th class="num">Required</th><th>Result</th></tr></thead>
      <tbody>${contrastRows}</tbody>
    </table>
  </section>
</main>
<script>
  const root = document.documentElement
  const button = document.getElementById('scheme')
  button.addEventListener('click', () => {
    const next = root.dataset.scheme === 'dark' ? 'light' : 'dark'
    root.dataset.scheme = next
    button.textContent = next === 'dark' ? 'Light' : 'Dark'
  })
</script>
</body>
</html>
`
}
