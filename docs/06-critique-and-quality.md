# 06 — Critique & Quality

Generated design is only as good as the thing judging it. Atelier judges in two
tiers, and the split is the whole design.

```
  variant
     │
     ▼
┌─────────────────────────────────────────────────────────────┐
│ TIER 1 · DETERMINISTIC         no model · milliseconds      │
│                                                             │
│  contrast arithmetic · token escapes · target size ·        │
│  ARIA conformance · focus order · reduced-motion ·          │
│  charter scale conformance · typecheck · lint               │
│                                                             │
│  Verdict: PASS or FAIL. Not an opinion. Not negotiable.     │
│  A P0 here never reaches the user.                          │
└─────────────────────────────────────────────────────────────┘
     │ survivors only
     ▼
┌─────────────────────────────────────────────────────────────┐
│ TIER 2 · JUDGEMENT             criticAgent · seconds        │
│                                                             │
│  Hierarchy · Clarity · Craft, each 0–10                     │
│  Findings with severity P0–P3                               │
│                                                             │
│  Verdict: advisory. Drives recommendation and refine loop.  │
└─────────────────────────────────────────────────────────────┘
```

**Nothing a machine can decide is given to a model.** Contrast is arithmetic. A
literal value in CSS is a parse. Target size is a measurement. Running those
through a language model makes them slower, more expensive, and wrong sometimes
— and an LLM will cheerfully be argued out of a verdict that a function will not.

**Nothing a machine cannot decide is pretended to be deterministic.** Whether a
card's hierarchy reads correctly is judgement. A rule that claims to measure it
produces components that pass every check and still look wrong.

> The two-tier split, and the Hierarchy / Clarity / Craft framing, follow
> [Impeccable](https://impeccable.style/) by Paul Bakaus, which separates source
> checks, browser checks and design review in the same way. Credit where it is
> due; the adaptation to a token-governed system is ours.

## Tier 1 — the deterministic checks

In `packages/critic`. Run on source and on the rendered preview. Each returns a
finding with a severity and, where possible, a fix.

### Source checks — parse the emitted files

| Check | Fails when | Sev |
| --- | --- | --- |
| `token-escape` | A literal colour, size, radius or duration appears in component CSS | P0 |
| `token-tier` | Component CSS references a tier-1 primitive token directly | P0 |
| `token-chain` | A tier-3 token resolves to nothing, or to a missing tier-2 token | P0 |
| `scale-conformance` | A value is off the charter's type, space or radius scale | P1 |
| `typecheck` | `tsc --noEmit` fails on the generated component | P0 |
| `no-atelier-import` | Output imports an `@atelier/*` package | P0 |
| `adapter-parity` | The same primitive produces different ARIA or keyboard behaviour across enabled adapters | P0 |
| `interaction` | The component claims an ARIA pattern but does not behave the way that pattern requires | P0 |
| `css-syntax` | An emitted selector is malformed, so the browser discards the whole rule | P0 |

### Rendered checks — measure the real DOM

| Check | Fails when | Sev |
| --- | --- | --- |
| `contrast` | A text pair is below the charter's ratio, measured against the **real** computed background, **in every scheme** | P0 |
| `aria-conformance` | axe-core violation, or the claimed ARIA pattern's required attributes are absent | P0 |
| `target-size` | An interactive target is below `constraints.targetSize.min` | P0 |
| `focus-visible` | No visible focus indicator, or it is indistinguishable from hover | P0 |
| `focus-order` | Tab order does not follow visual order | P1 |
| `reduced-motion` | Animation still runs under `prefers-reduced-motion: reduce` | P1 |
| `content-visible` | An element sits at `opacity: 0` with no animation having run | P1 |
| `overflow` | Content clips or overlaps at 320px, 768px and 1440px | P1 |
| `rtl` | Layout breaks under `dir="rtl"` | P2 |

**`adapter-parity` earns its place, and now exists.**
[M0](09-m0-findings.md) found a bug that typechecked and passed every React
test: state derived from an option was not re-derived in `sync`, which React
hides (options arrive on the first render) and custom elements expose (object
props arrive after construction). Rendering the same primitive in two adapters
and comparing is the only check that finds that class of bug, and a generator
will produce it.

`packages/parity` does this two ways. It renders the same UI SDK primitive in
React, Vue, Svelte, Solid, Web Components and Angular; and it renders every
adapter *this product emits* — React, Vue, Solid, Svelte, Angular — side by
side. The second is where our own mistakes live: a dropped nested part, a
class overwritten rather than merged, a variant attribute on the wrong
element. All of them typecheck.

Parity is measured on **what assistive technology and a keyboard can tell
apart**: exposed nodes with their roles, slots, tab stops and `aria-*`, plus
the pattern's own behavioural contract. Not the HTML. A web component must
wrap its control in a host element, and that host carries `role="none"` — "I
am not in the accessibility tree" — so counting it as a difference would be
misreading ARIA rather than finding a bug
([ADR-0022](adr/0022-parity-is-the-accessibility-tree.md)).

**And one instrument is not enough.** A checkbox's tick is `aria-hidden`, so
it is correctly absent from that comparison — which means an adapter can
render it with mangled attribute names and nothing notices. One did: a JSX
string put through `innerHTML` produced `strokewidth="{2}"` instead of
`stroke-width="2"`, and the tick came out at the wrong weight. So parity also
compares the attribute *names* each adapter puts on the elements the
accessibility tree cannot see
([ADR-0023](adr/0023-decorative-markup-needs-its-own-instrument.md)).

**Part of ARIA conformance is already free.** UI SDK's types tie a slot's
declared `role` to the attributes and handlers it must provide, so a primitive
claiming a role without its required ARIA fails `tsc`. The rendered axe check
still matters — types cannot see focus order — but the floor is higher than
planned.

Contrast is computed against the actual rendered background, not the token the
CSS names. Grey text that *should* sit on white but sits on a tinted surface is
the single most common real contrast failure, and only measurement catches it.

### Behaviour is a separate question from markup

`aria-conformance` asks whether the markup carries the attributes a pattern
requires. The **interaction check** asks whether the component *does* what the
pattern requires: a modal traps focus and returns it, Escape dismisses, a
tablist has one tab stop, a radio group's arrows move and select.

Those are the parts a keyboard or screen-reader user actually meets, and they
are invisible to every other check in the suite. A dialog can carry every
correct attribute, pass contrast in both schemes, render beautifully — and
strand a keyboard user behind it.

**A component opts in by claiming a pattern.** The claim in its plan selects
the contract, so claiming `dialog` and not trapping focus is a broken claim
rather than a missing feature. Every pattern the catalogue claims now has one:
`dialog`, `tabs`, `radiogroup`, `slider`, `button`, `switch`, `checkbox`,
`textbox`. The registry still returns nothing for a pattern nobody has written
a contract for — otherwise adding a component with a new pattern would silently
look like a pass.

Each is the behaviour that pattern's users depend on and that nothing else in
the suite can see:

| Pattern | What the contract drives |
| --- | --- |
| `dialog` | Opens from its trigger by keyboard, moves focus in, has a backdrop, traps focus, Escape dismisses, focus returns to the trigger |
| `tabs` | One tab stop, arrows traverse, a disabled tab stays reachable but unselectable, one Tab leaves the list |
| `radiogroup` | One tab stop, arrows move *and* select, one Tab leaves the group |
| `slider` | Arrows step symmetrically, Home and End jump to the ends, the declared range is never exceeded |
| `button` | Space **and** Enter both activate it |
| `switch` | Space toggles it both ways, and the accessible state follows the visible one |
| `checkbox` | The same, in both directions — a toggle that only goes on is still broken |
| `textbox` | It takes typed input, and holds what was typed |

The last four read like nothing — one key each, and the platform does it for
free. That is exactly what made them easy to leave until last, and it is not
what makes them safe. `<div role="button" tabindex="0" onClick>` is in half the
component libraries on npm: right role, right tab stop, an accessible name, a
focus ring, perfect with a mouse, and Space scrolls the page.

Two of them are worth describing, because the check is not the obvious one.

**Button activation is observed by listening for `click`**, not by asking the
component to report an activation. A real `<button>` synthesises a click from
both Space and Enter; an element with only a click handler never sees one. The
discriminator needs no cooperation from the thing under test, which is what
makes it a contract rather than a convention.

**A switch is checked twice, by two different means.** Space, for whether it
can be operated at all — and then a click, for whether `aria-checked` follows
the styling. A toggle that flips `data-checked` so the CSS can restyle it and
never updates `aria-checked` *looks* like it works: a sighted mouse user
watches the track slide, and a screen-reader user is told "off" for the rest of
the session. Two separate defects, reported separately, so a missing keyboard
handler does not mask the quieter one.

The specimen and the interaction scenario are **different renderings on
purpose**. A specimen is arranged to be looked at beside other components, so a
modal renders inline and without its backdrop. A scenario is arranged to be
used, so it is the real thing alone on its own page.

> **Never skip quietly.** The first runner *called* the scenario instead of
> rendering it as a component, so any hook inside threw, the page stayed empty,
> and it moved on reporting zero findings. A contract that never runs is
> indistinguishable from one that passes. A scenario that does not mount is now
> a P0 in its own right, and a missing scenario reports differently from a
> broken one.

### Three things a rendered contrast check must get right

All three were learned the hard way in M1, measuring the specimen page in a
real browser against a compiler that claimed everything passed.

1. **Resolve colours through a canvas, not by parsing the string.**
   `getComputedStyle` returns the colour in its *authored* space — `oklch(…)`
   or `oklab(…)`, not `rgb(…)`. A regex that assumes three 0–255 numbers reads
   `oklch(0.1775 0.0002 278.28)` as a near-black RGB triple and reports 1:1 for
   everything. Paint the colour into a 1×1 canvas and read the pixel back.

2. **Disable transitions and animations before measuring.** A declaration with
   a `transition` returns the *animating* value mid-flight. Worse, a browser
   pane that is hidden or throttled does not advance the transition at all, so
   "wait 500ms and measure" is not reliable — the value never settles. Inject
   `* { transition: none !important; animation: none !important }` first. This
   is what produced a button measuring 4.18:1 that was really 4.92:1.

3. **Leave headroom for 8-bit quantisation.** The compiler solves in continuous
   OKLCH and can land on exactly 3.00:1; the emitted colour is then rounded to
   8-bit sRGB and renders at 2.99:1 — a failing border that every unit test
   passes. The solver now targets 1% above the constraint. Verify the
   *rendered* value, not the computed one.

### The P0 gate

A variant with an unrepaired P0 is **never shown to the user**. The step
attempts one deterministic repair — raise a lightness step, swap a semantic
token, add the missing attribute — re-checks, and drops the variant if it still
fails.

This is why `choose-direction` sometimes shows two options instead of three. Two
real options beat three where one is broken, and showing a user something
inaccessible and asking them to judge it wastes their attention on a question
the machine already answered.

## Tier 2 — the rubric

Three axes, 0–10, judged on the rendered component across its state matrix.

### When there is no judge, there is no score

The judge is an interface with two implementations, and the one used when no
model is configured **abstains**. It does not estimate.

This is ADR-0008's own rule turned on us. A heuristic that scored "hierarchy"
out of ten from things that can be counted — token count, finding count, how
far a direction departs from the recipe — would populate every card and mean
nothing, and it would read exactly like the judgement it is standing in for.

So the verdict is a union, not an object with optional scores:

```ts
{ source: 'judge',     hierarchy, clarity, craft, score, reason, findings }
{ source: 'abstained', reason, findings }
```

There is no field on the abstaining arm to read a fabricated 7 from. Three
consequences follow, and all three are deliberate:

- **An abstention never clears the quality floor.** Auto-acceptance requires a
  judgement; without one the decision belongs to the person, which is the whole
  reason the run suspends.
- **The recommendation declares its basis.** `deterministic` means an ordering
  by countable facts, and the reason text says so in words.
- **The studio renders an absence as an absence** — a different shape, not a
  dash where a number goes, and headed "Listed first" rather than
  "Recommended". A dash in the number's slot reads as *judged, and it scored
  nothing*, which is a claim nobody made.

See [ADR-0016](adr/0016-the-judge-abstains.md).

### And when there is one, a failure is still not a score

The model-backed judge holds to one rule, and every path in it was written to
serve that rule: **a model failure never becomes a score.** Malformed output,
a score off the scale, a refusal, a timeout, a network error, no screenshot
readable — each returns an abstention carrying the reason.

Two of those deserve naming:

- **Out-of-range scores are refused, not clamped.** A judge returning 97 for
  hierarchy has not understood the scale. Clamping it to 10 would turn that
  into "this component is perfect".
- **A hang abstains.** There is a person at the end of this loop, and a
  verdict that never arrives is worse than one that says it did not.

The judge is shown **eight screenshots, chosen deterministically** — resting
states first, both schemes — out of the forty-eight a four-variant component
produces. Partly cost, mostly judgement: forty pictures of a button is an
invitation to comment on whichever one happened to be last. Determinism
matters for a second reason: the same component is always shown the same
pictures, so a difference between two runs is the judge's and not the
sampler's, which is what makes measuring its stability mean anything.

See [ADR-0021](adr/0021-the-judge-is-wired.md), which also records exactly
what has and has not been run against a live model.

### Hierarchy — *does my eye go to the right place?*

What is scored: whether the primary action is visually primary; whether heading
and body differ on at least two of size, weight and colour; whether grouping
reflects relationship, with tighter space inside a group than between groups;
whether emphasis is spent on what matters.

| | |
| --- | --- |
| **9–10** | One obvious entry point. Grouping is unambiguous. Nothing competes |
| **7–8** | Reads correctly; one element slightly over- or under-weighted |
| **5–6** | Flat. Everything the same weight, or two things competing for primary |
| **0–4** | Actively misleading. The eye goes to the wrong thing first |

### Clarity — *do I know what this is and what it will do?*

Labels say what happens; states are distinguishable without colour alone;
disabled reads as disabled and not as low-contrast enabled; loading, empty and
error are designed rather than defaulted; nothing is ambiguous at a glance.

| | |
| --- | --- |
| **9–10** | Every state unmistakable. No label needs a second read |
| **7–8** | Clear; one state under-designed, typically empty or loading |
| **5–6** | A state is ambiguous, or a label is vague ("Submit", "OK") |
| **0–4** | A user could take the wrong action |

### Craft — *does this look made rather than generated?*

Optical alignment, not just mathematical; spacing on the charter's rhythm; a
deliberate shape language; restrained elevation; motion that settles rather than
performs; density consistent with the rest of the system.

| | |
| --- | --- |
| **9–10** | Considered. Details hold up under zoom |
| **7–8** | Solid. A detail or two off the scale |
| **5–6** | Generic. Technically fine, visually default |
| **0–4** | Off-system. Arbitrary values, mismatched radii, stock shadows |

`constraints.qualityFloor` in the charter sets the minimum on each axis for
auto-acceptance. Default 7. Below it, the refine loop runs.

## Severity scale

| | Meaning | Effect |
| --- | --- | --- |
| **P0** | Broken. Inaccessible, unusable, or violates a charter constraint | Blocks. Never shown, never accepted |
| **P1** | Wrong. Violates the charter's intent or a quality rule | Shown. Blocks auto-accept, user may override |
| **P2** | Off. Inconsistent with the system but defensible | Shown as advisory |
| **P3** | Polish. Worth noting, not worth blocking | Listed in `meta.json` |

Every finding carries a location, the rule, what was observed, and a concrete
fix. `"The spacing feels off"` is not a finding. `"P2 · option row height 32px;
charter density specifies 36px for list rows; set --at-combobox-row-height to
var(--at-size-9)"` is.

## Anti-patterns the critic looks for

Not style policing — each is a specific, recognisable way generated UI goes
wrong. The full catalogue is in the `component-critique` skill.

**Shape and surface.** Cards nested inside cards. A hairline border *and* a
wide soft shadow on the same edge — choose one. Radii that do not scale with the
element. Decorative glassmorphism. Glow borders.

**Colour.** Grey text on a coloured background. Gradient text. Radial glow
halos. Untinted pure-grey neutrals beside a saturated brand colour. Colour as
the only carrier of meaning.

**Type.** A single line-height applied to everything. Body text under 16px.
Measure beyond 75ch. All-caps paragraphs. Justified text. Letter-spacing
loosened on body copy. Headings and body that differ only in size.

**Spacing.** Identical gaps everywhere, so grouping carries no information. More
space below a heading than above it. Padding so tight the control looks clipped.
Text touching the viewport edge.

**Motion.** Bounce or elastic easing on a routine action. Pulsing dots that
signal nothing. Blinking cursors where nobody types. Auto-scrolling marquees
with no pause. Entrance animations that leave content invisible on failure.

**Structure.** A settings dialog that should be a page. Every state rendered the
same way. Disabled styled as merely faint.

## What the critic is not told

The `criticAgent` receives the rendered variant, the charter, and the state
matrix. It does **not** receive the variant's label, the brief, the
recommendation, or which agent produced it.

A judge that knows the system's preferred answer confirms it. This matters more
than any single rule in the rubric, because a critic that agrees with the
generator is an expensive way of producing no signal at all.
