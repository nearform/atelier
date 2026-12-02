import { buildRamp } from '../src/color/palette.js'
import { contrastOklch, oklchToHex, oklchToRgb, relativeLuminance } from '../src/color/oklch.js'
const T = { normalText: 4.5, nonText: 3, highContrastText: 11 }
for (const scheme of ['light', 'dark'] as const) {
  const r = buildRamp({ hue: 243, chroma: 0.17 }, scheme, T)
  console.log('\n--', scheme)
  r.forEach((s, i) => console.log(
    String(i + 1).padStart(2), oklchToHex(s),
    'L=' + s.l.toFixed(3), 'c=' + s.c.toFixed(3),
    'Y=' + relativeLuminance(oklchToRgb(s)).toFixed(4),
    'vs1=' + contrastOklch(s, r[0]!).toFixed(2)))
}
