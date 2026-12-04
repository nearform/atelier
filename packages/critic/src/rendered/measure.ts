/**
 * The page-side half of the rendered checks. Injected into the browser, so it
 * must be self-contained and import nothing.
 *
 * Three rules it exists to honour, each learned the hard way in M1:
 *
 *  1. Resolve colours through a canvas. `getComputedStyle` returns the colour
 *     in its AUTHORED space — `oklch(...)`, `oklab(...)` — not `rgb(...)`. A
 *     regex expecting three 0-255 numbers reports 1:1 for everything.
 *  2. Kill transitions first. A transitioning property returns its mid-flight
 *     value, and a throttled or hidden page never advances it, so waiting does
 *     not help. This made a 4.92:1 button measure 4.18:1.
 *  3. Measure the real computed background, walking up through transparency.
 */
export const MEASURE_SOURCE = String.raw`
(() => {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const ctx = canvas.getContext('2d', { willReadFrequently: true })

  function srgb(css) {
    ctx.clearRect(0, 0, 1, 1)
    ctx.fillStyle = '#000'
    ctx.fillStyle = css
    ctx.fillRect(0, 0, 1, 1)
    const d = ctx.getImageData(0, 0, 1, 1).data
    return [d[0], d[1], d[2], d[3] / 255]
  }

  function luminance(p) {
    const f = (x) => {
      x /= 255
      return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)
    }
    return 0.2126 * f(p[0]) + 0.7152 * f(p[1]) + 0.0722 * f(p[2])
  }

  function ratio(a, b) {
    const la = luminance(srgb(a))
    const lb = luminance(srgb(b))
    const hi = Math.max(la, lb)
    const lo = Math.min(la, lb)
    return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100
  }

  function effectiveBackground(el) {
    let node = el
    while (node) {
      const bg = getComputedStyle(node).backgroundColor
      const parts = srgb(bg)
      if (parts[3] > 0.95) return bg
      node = node.parentElement
    }
    return getComputedStyle(document.body).backgroundColor || '#ffffff'
  }

  function disableMotion() {
    const style = document.createElement('style')
    style.setAttribute('data-atelier-measure', '')
    style.textContent =
      '*,*::before,*::after{transition:none!important;animation:none!important}'
    document.head.appendChild(style)
  }

  function box(el) {
    const r = el.getBoundingClientRect()
    return { width: Math.round(r.width), height: Math.round(r.height) }
  }

  /**
   * Split the outline from everything else.
   *
   * Chromium draws its own focus ring (outline-style: auto) on a focused
   * control. Lumping it in with the author's styles makes focus-visible look
   * different from hover even when the stylesheet says nothing about focus at
   * all — which is precisely the case worth reporting.
   */
  function styleSignature(el) {
    const s = getComputedStyle(el)
    return {
      outline: [s.outlineStyle, s.outlineWidth, s.outlineColor, s.outlineOffset].join('|'),
      uaOutline: s.outlineStyle === 'auto',
      rest: [s.boxShadow, s.borderColor, s.borderWidth, s.backgroundColor, s.color].join('|'),
      // Separate, because a press is sometimes a nudge rather than a colour
      // and a check reading only the paint signature would call that no
      // feedback at all. Kept out of that signature on purpose: the
      // focus-vs-hover comparison has been right for seven milestones
      // without it, and this is not the change that should alter it.
      // (No backticks in here: the whole file is one raw template.)
      transform: s.transform,
    }
  }

  window.__atelier = {
    disableMotion,
    inspect(selector) {
      const el = document.querySelector(selector)
      if (!el) return null
      const s = getComputedStyle(el)
      const bg = effectiveBackground(el)
      return {
        text: s.color,
        background: bg,
        contrast: ratio(s.color, bg),
        // A switch track and an unchecked checkbox render no text at all.
        // Measuring "text contrast" on them compares an inherited colour that
        // nothing paints against a background — a number with no meaning.
        hasText: (el.textContent ?? '').trim().length > 0,
        fontSizePx: parseFloat(s.fontSize),
        opacity: parseFloat(s.opacity),
        visibility: s.visibility,
        display: s.display,
        box: box(el),
        signature: styleSignature(el),
        role: el.getAttribute('role') || el.tagName.toLowerCase(),
        ariaDisabled: el.getAttribute('aria-disabled'),
        disabled: el.hasAttribute('disabled'),
        tabIndex: el.tabIndex,
      }
    },
  }
})()
`
