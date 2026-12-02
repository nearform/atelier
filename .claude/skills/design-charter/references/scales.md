# Reference — scales

Default values the compiler uses when the charter does not override them. These
are starting points chosen to be defensible, not sacred; the charter's job is to
move them deliberately.

## Type scale

`baseSize` 16px. Modular, ratio from the charter.

| Ratio | Use | Feel |
| --- | --- | --- |
| 1.125 | Very dense tools, data-heavy | Steps barely separate; hierarchy must come from weight and colour |
| **1.2** | **Default for product UI** | Clear separation, nothing shouts |
| 1.25 | Marketing-leaning, content sites | Generous |
| 1.333+ | Editorial, landing pages | Dramatic; needs real care at small steps |

Steps at ratio 1.2, base 16 (rounded to 0.5px, emitted in rem):

| Step | px | Typical role |
| --- | --- | --- |
| -1 | 13 | Captions, help text. **Never body copy** |
| 0 | 16 | Body, controls |
| 1 | 19 | Lead paragraph, small heading |
| 2 | 23 | Section heading |
| 3 | 28 | Page heading |
| 4 | 33 | Display |
| 5 | 40 | Hero. Rare in product UI |

Any size off this scale fails `scale-conformance` at P1.

## Line height

Role-dependent, always. This is the rule most often broken and most visible when
it is.

| Role | Value | Why |
| --- | --- | --- |
| Body | 1.5–1.6 | Long-form legibility; rises with measure |
| Lead | 1.4 | Larger text needs proportionally less |
| Heading | 1.1–1.2 | Tight, so a multi-line heading reads as one object |
| Control label | 1.0 | Single line; anything more mis-centres the control |
| Dense table row | 1.3 | Compromise; below 1.25 starts to feel cramped |

Headings use `text-wrap: balance`. Prose uses `text-wrap: pretty`.

## Weights

Three minimum: body 400, emphasis 500, heading 600. Hierarchy must use at least
two of size, weight and colour — the critic checks it.

Never: letter-spacing loosened on body copy (short uppercase labels only),
all-caps paragraphs, justified text.

## Spacing

Base 4px. Not a linear scale — the useful values bunch low and spread high.

| Step | px | Use |
| --- | --- | --- |
| 0 | 0 | — |
| 1 | 4 | Icon-to-label, inside a tight control |
| 2 | 8 | Control padding, related items |
| 3 | 12 | Form field gaps |
| 4 | 16 | Default gap, card padding |
| 6 | 24 | Group separation |
| 8 | 32 | Section padding |
| 12 | 48 | Major section separation |
| 16 | 64 | Page rhythm |
| 24 | 96 | Large layout |

Rules: tighter inside a group than between groups; more space above a heading
than below it; body text never touches the viewport edge.

## Radius

Scales with the element. A large radius on a small control looks like a mistake
because it is one.

| Token | Default | Applies to |
| --- | --- | --- |
| `--at-radius-control` | 6–8px | Buttons, inputs, chips |
| `--at-radius-card` | 10–12px | Cards, panels, popovers |
| `--at-radius-surface` | 14–16px | Sheets, dialogs, large surfaces |
| `--at-radius-full` | 9999px | Avatars, pills — deliberate, never default |

Guidance: a radius above ~1/4 of the element's smaller dimension reads as
extreme. Nested elements use a smaller radius than their parent, not the same.

## Palette — twelve steps

Generated in OKLCH by walking lightness, with chroma eased down at the extremes
to stay in gamut. Step semantics follow Radix Colors' model:

| Steps | Role |
| --- | --- |
| 1–2 | App and subtle backgrounds |
| 3–5 | Component backgrounds: normal, hover, active |
| 6–8 | Borders: subtle, normal, strong / focus ring |
| 9 | **Solid fill.** The brand colour as people think of it |
| 10 | Solid hover |
| 11 | Low-contrast text. Must meet 4.5:1 on steps 1–2 |
| 12 | High-contrast text |

Every pair the compiler emits for text is contrast-verified. Predictable is not
correct.

Neutral chroma defaults to `0.006`, tinted toward the brand hue. Zero is
refused.

## Elevation

Three levels maximum. Pick shadow *or* border on an edge, never both.

| Level | Use | Shape |
| --- | --- | --- |
| 0 | Flat, on-surface | Border only |
| 1 | Raised: cards, raised buttons | Small soft shadow, low opacity |
| 2 | Floating: popovers, dropdowns | Medium shadow, slight spread |
| 3 | Overlay: dialogs, sheets | Large diffuse shadow |

Never: an unblurred offset shadow of 4px or more unless it is a deliberate
style; a hairline border *and* a wide soft shadow on the same card; decorative
glassmorphism; glow borders.

## Motion

| Token | ms | Use |
| --- | --- | --- |
| `--at-duration-instant` | 80 | Press feedback, hover on small targets |
| `--at-duration-fast` | 150 | Hover, focus ring, small transitions |
| `--at-duration-normal` | 220 | Popovers, disclosure, entering content |
| `--at-duration-slow` | 320 | Large surfaces, dialogs. Rare |

Easing: `cubic-bezier(0.2, 0, 0, 1)` standard; `cubic-bezier(0.3, 0, 1, 1)` for
exits. **No bounce or elastic on routine actions** — let things settle.

Staggered lists: 40–70ms between items, total under ~400ms.

`prefers-reduced-motion: reduce` removes transforms and durations, keeps opacity
changes under 100ms. Content must be visible by default: never animate in from
`opacity: 0` without a visible fallback, or a failed animation leaves an empty
page.
