---
name: component-critique
description: Judge a generated component's design quality using Atelier's two-tier critique — deterministic checks then the Hierarchy/Clarity/Craft rubric. Use when reviewing a component variant, writing or changing a check in packages/critic, tuning the criticAgent, interpreting a verdict, or deciding whether a finding is P0, P1, P2 or P3.
---

# Component Critique

Generated design is only as good as the thing judging it. Atelier judges in two
tiers and the split is the whole design.

Full specification: `docs/06-critique-and-quality.md`.

## The split, and why it matters

**Nothing a machine can decide goes to a model.** Contrast is arithmetic. A
literal value in CSS is a parse. Target size is a measurement. Running these
through a language model makes them slower, more expensive, occasionally wrong —
and a model can be argued out of a verdict that a function will not.

**Nothing a machine cannot decide is faked as deterministic.** Whether a card's
hierarchy reads correctly is judgement. A rule claiming to measure it produces
components that pass every check and still look wrong.

When adding a check, ask which side of that line it falls on. The pressure will
always be to move a fuzzy check into tier 1 because it is cheaper there. Resist
it: a confident rule producing nonsense is worse than no rule.

```
variant → TIER 1 deterministic → P0 gate → TIER 2 judge → verdict
          PASS/FAIL, not an      broken    Hierarchy
          opinion                variants  Clarity
                                 never     Craft
                                 shown     + findings
```

Tier 1 runs first. Judging a variant that will be dropped is pure waste.

## Tier 1 — deterministic

Source checks: `token-escape`, `token-tier`, `token-chain`, `scale-conformance`,
`typecheck`, `no-atelier-import`. Implemented in `packages/critic`.

Rendered checks: `contrast`, `aria-conformance`, `target-size`, `focus-visible`,
`focus-order`, `reduced-motion`, `content-visible`, `overflow`, `rtl`.

The full table with severities is in `docs/06-critique-and-quality.md`.

Four rules for writing one:

- **Measure the rendered result, not the source.** Contrast is computed against
  the real computed background. Grey text that *should* sit on white but sits on
  a tinted surface is the most common real contrast failure, and only
  measurement catches it.
- **A check without a failing fixture is not a check.** Every check ships a
  passing and a failing fixture. The failing one is the test that matters.
- **Emit a fix, not a complaint.** A finding names the rule, the location, the
  observed value, and the concrete change.
- **One finding per defect, not one per rule.** `unit-policy` was a separate
  check until it turned nine real defects into fourteen lines by duplicating
  every `token-escape`. It is folded in. If two rules can fire on one
  declaration, decide which one owns it.

### The browser's own styles can hide a defect

Chromium draws its *own* focus ring (`outline-style: auto`) on a focused
control. A check that compares whole computed styles therefore sees
focus-visible and hover as different even when the stylesheet says nothing
about focus at all — the exact case worth reporting.

Separate the UA ring from the author's styles and report three outcomes:
identical authored styles with no ring of its own (**P0**), a ring that is only
the browser default (**P1** — the indicator is not part of the system), and a
real authored ring (pass). The same caution applies to any check comparing
computed styles: ask what the UA contributes before trusting a difference.

### Measuring a rendered colour — three traps

All three cost real time in M1, with a compiler that claimed everything passed.

1. **Resolve through a canvas.** `getComputedStyle` returns the *authored*
   colour space — `oklch(…)`, `oklab(…)` — not `rgb(…)`. Parsing the string as
   three 0–255 numbers reports 1:1 for every pair. Paint into a 1×1 canvas and
   read the pixel.
2. **Kill transitions first.** `* { transition: none !important; animation:
   none !important }`. A transitioning property returns its mid-flight value,
   and a hidden or throttled browser pane never advances it — so waiting does
   not help. This made a 4.92:1 button measure 4.18:1.
3. **Leave headroom for 8-bit rounding.** A value solved to exactly 3.00:1
   renders at 2.99:1 once quantised. The charter compiler targets 1% above the
   constraint; a check must assert on the rendered value regardless.

### The P0 gate

A variant with an unrepaired P0 is **never shown to a user**. The step attempts
one deterministic repair — raise a lightness step, swap a semantic token, add
the missing attribute — re-checks, and drops the variant if it still fails.

This is why a decision sometimes offers two options instead of three. Two real
options beat three where one is broken. Showing someone an inaccessible
component and asking them to judge it spends their attention on a question the
machine already answered.

### Behaviour is a separate question from markup

A component that **claims** an ARIA pattern is driven against that pattern's
contract. Attributes are what `aria-conformance` checks; this is what the
pattern requires the component to *do*, and nothing that reads markup can see
it.

| Pattern | What the contract drives |
| --- | --- |
| `dialog` | Opens by keyboard, focus moves in, a backdrop exists, focus is trapped, Escape dismisses, focus returns |
| `tabs` | One tab stop, arrows traverse, a disabled tab stays reachable |
| `radiogroup` | One tab stop, arrows move *and* select |
| `slider` | Arrows step symmetrically, Home and End jump, the range is never exceeded |
| `button` | Space **and** Enter both activate it |
| `switch` / `checkbox` | Space toggles both ways, and the accessible state follows the visible one |
| `textbox` | It takes typed input and holds what was typed |

Two of these are not the obvious check, and the difference matters:

- **Activation is observed by listening for `click`**, not by asking the
  component to report it. A real `<button>` synthesises a click from both keys;
  a div with an onClick never sees one. The discriminator needs no cooperation
  from the thing under test.
- **A toggle is checked twice, by two means.** Space, for whether it can be
  operated at all; then a click, for whether `aria-checked` follows the
  styling. A control that flips `data-checked` and never updates `aria-checked`
  looks like it works — a mouse user watches it move, a screen-reader user is
  told "off" all session. Two defects, reported separately.

**Write the failing fixture first.** A contract that never fires is
indistinguishable from one that passes. Every contract here ships a component
that renders correctly, passes axe and contrast, and is broken.

## Tier 2 — the rubric

Three axes, 0–10, judged on the rendered component across its state matrix.

> **If there is no judge, there is no score.** The abstaining implementation
> returns a verdict with *no scores on it at all* — a union arm, not optional
> fields — so nothing can read a fabricated 7. Scoring "hierarchy" out of ten
> from things that can be counted would read exactly like judgement and carry
> none, which is the rule at the top of this skill applied to ourselves. An
> abstention never clears the quality floor, the recommendation declares its
> basis, and a UI shows an absence as an absence rather than a dash where a
> number goes. See `docs/adr/0016-the-judge-abstains.md`.

### Hierarchy — *does my eye go to the right place?*

Is the primary action visually primary? Do heading and body differ on at least
two of size, weight and colour? Does grouping reflect relationship — tighter
space inside a group than between groups? Is emphasis spent on what matters?

**9–10** one obvious entry point, unambiguous grouping, nothing competing ·
**7–8** reads correctly, one element slightly over- or under-weighted ·
**5–6** flat, or two things competing for primary ·
**0–4** actively misleading

### Clarity — *do I know what this is and what it will do?*

Do labels say what happens? Are states distinguishable without relying on
colour? Does disabled read as disabled rather than as low-contrast enabled? Are
loading, empty and error designed rather than defaulted?

**9–10** every state unmistakable, no label needs a second read ·
**7–8** clear, one state under-designed (usually empty or loading) ·
**5–6** an ambiguous state, or a vague label ("Submit", "OK") ·
**0–4** a user could take the wrong action

### Craft — *does this look made rather than generated?*

Optical alignment, not just mathematical. Spacing on the charter's rhythm. A
deliberate shape language. Restrained elevation. Motion that settles rather than
performs. Density consistent with the rest of the system.

**9–10** considered, details hold up under zoom ·
**7–8** solid, a detail or two off the scale ·
**5–6** generic — technically fine, visually default ·
**0–4** off-system: arbitrary values, mismatched radii, stock shadows

`constraints.qualityFloor` sets the minimum per axis for auto-acceptance.
Default 7.

## Severity

| | Meaning | Effect |
| --- | --- | --- |
| **P0** | Broken — inaccessible, unusable, or violates a charter constraint | Blocks. Never shown, never accepted |
| **P1** | Wrong — violates charter intent or a quality rule | Shown. Blocks auto-accept; user may override |
| **P2** | Off — inconsistent with the system but defensible | Advisory |
| **P3** | Polish — worth noting, not worth blocking | Recorded in `meta.json` |

**A finding must be actionable.** "The spacing feels off" is not a finding.
"P2 · option row height 32px; charter density specifies 36px for list rows; set
`--at-combobox-row-height` to `var(--at-size-9)`" is.

## What the critic is not told

The judge receives the rendered variant, the charter and the state matrix. Not
the variant's label, not the brief, not the recommendation, not which agent
produced it.

A judge that knows the preferred answer confirms it. This matters more than any
individual rule in the rubric — a critic that agrees with the generator is an
expensive way to produce no signal.

## Anti-pattern catalogue

Specific, recognisable ways generated UI goes wrong. Full list with detection
notes: [`references/anti-patterns.md`](references/anti-patterns.md).

Short version — **shape**: cards in cards; border *and* wide shadow on one edge;
radii that do not scale with the element; decorative glassmorphism.
**Colour**: grey text on a coloured background; gradient text; radial glow
halos; untinted greys beside a saturated brand; colour as the only carrier of
meaning. **Type**: one global line-height; body under 16px; measure past 75ch;
all-caps paragraphs; headings that differ from body only in size.
**Spacing**: identical gaps everywhere; more space below a heading than above;
padding so tight the control looks clipped. **Motion**: bounce on routine
actions; pulsing dots signalling nothing; entrance animations that leave content
invisible when they fail. **Structure**: a settings dialog that should be a
page; every state rendered identically; disabled styled as merely faint.

## Credit

The source / rendered / judgement split and the Hierarchy · Clarity · Craft
framing follow [Impeccable](https://impeccable.style/) by Paul Bakaus. The P0
gate before the judge, the token-tier checks and the blind-judge rule are
Atelier's. Nothing here is copied from that repository.
