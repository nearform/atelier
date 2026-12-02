# 08 — Roadmap

Ordered by what de-risks the most, soonest. Each milestone ends in something
runnable, because a design tool that cannot be looked at cannot be judged.

## M0 — Prove the substrate ✅ *complete, 2026-12-02*

- [x] Hand-write a bespoke `definePrimitive` from raw behaviours. **Pass** — and
      it corrected three API assumptions. `createPopup` turned out not to be
      public at all.
- [x] Render it through `@ui-sdk/react`'s `createParts`. **Pass** — correct
      `data-slot` naming, roving tab stop on the checked item, full ARIA.
- [x] Probe a non-React adapter. **Pass** — `@ui-sdk/web`, same primitive, zero
      changes, identical keyboard behaviour. All six adapters exist on npm.
- [x] Mastra suspend/resume across processes with LibSQL. **Pass** — a cold
      process recovered the run by id and resumed it to success.

**Outcome:** the architecture survives. Full write-up, including the two bugs
the spike found and the eight amendments it forced, in
[09 — M0 findings](09-m0-findings.md).

The biggest change was not a risk being retired but a discovery: UI SDK ships
~60 complete primitives, so most components are a styling problem rather than a
code-generation problem ([ADR-0013](adr/0013-prefer-shipped-primitives.md)).

## M1 — Charter and tokens ✅ *complete, 2026-12-02*

- [x] `packages/charter`: Zod schema, OKLCH palette generation, three-tier token
      compiler, contrast verification. **209 tests**, including the published
      OKLCH reference values and every ramp invariant across 12 hues × 2 schemes.
- [x] `packages/critic`: `token-escape`, `token-tier`, `token-chain`,
      `no-atelier-import`. **23 tests**, each with a passing *and* a failing
      fixture.
- [x] CLI: `atelier charter init | compile | specimen | check`.
- [x] A specimen page rendered from a charter, in both schemes.

**Exit criterion met.** A charter goes in; 153 tokens and 44 verified contrast
pairs come out; the specimen renders in light and dark. Verified by measuring
the rendered page in a browser, not by trusting the compiler — which is how the
two real bugs below were found.

```
atelier charter init --name Northwind --brand '#5b5bd6' --density compact
atelier charter compile charter.json --out tokens.css
atelier specimen charter.json --out specimen.html
atelier check charter.json src/**/*.css
```

### What M1 got wrong first

- **The ink token was not scheme-aware.** `--at-*-text-on-solid` resolved to
  `var(--at-neutral-12)`, which is near-black in a light scheme and *near-white*
  in a dark one. The compiler verified against an abstract near-black and
  reported 5.3:1 for a button the browser rendered at 2.2:1. Ink is now the
  neutral step each scheme actually has (`12` light, `1` dark), and verification
  uses the colour it emits.
- **Solving to exactly the target left no room for rounding.** A border solved
  to 3.00:1 rendered at 2.99:1 after 8-bit quantisation. The solver now targets
  1% above the constraint.
- **One defect was reported twice.** `unit-policy` duplicated every
  `token-escape`; it is folded in. Dead rules and duplicate findings both make
  the list unreadable.

Both colour bugs passed every unit test. Only measuring the rendered page found
them — the same lesson M0 taught about cross-framework rendering, in a new
place. The three rules a rendered check must follow are in
[06](06-critique-and-quality.md).

## M2 — One component, end to end, headless ✅ *complete, 2026-12-02*

- [x] `packages/forge-kit`: the `ComponentPlan` contract, the shipped-primitive
      catalogue, a deterministic planner, and emitters for tokens, CSS, the
      React adapter, stories, tests, `meta.json` and the package scaffold.
- [x] `packages/critic`: rendered checks via Playwright + axe — contrast,
      target size, focus-visible, content-visible, ARIA conformance.
- [x] `packages/pipeline`: plan → emit → static → typecheck → rendered → write,
      shared by the CLI and the workflow.
- [x] `apps/engine`: the `componentPass` Mastra workflow over that pipeline,
      with LibSQL storage.
- [x] CLI: `atelier component`.

**Exit criterion met.**

```
$ atelier component charter.json "Button: primary, secondary, ghost, danger"
plan      Button · shipped · @ui-sdk/core/button
          4 variants × 6 states, 19 tier-3 tokens
emit      10 files
static    0 finding(s)
typecheck clean
rendered  24 stories × 2 schemes · 0 finding(s)
✓ Button written to out/system
```

Nothing reaches the output directory until every gate passes; the pass stages
into a temp directory and moves only on success.

### Eight components, and what adding them taught

Button alone did not prove the pipeline generalised, so the catalogue and the
recipes now cover **Button, Switch, Checkbox, Input, Tabs, RadioGroup, Slider
and Dialog** — chosen to exercise three different compositions, and then three
structural shapes the first five never touched: a part nested inside another
part (the radio's dot), a four-level fixed structure (the slider), and a root
that renders no element at all (the dialog).

| | |
| --- | --- |
| `nestedIn` | a part nests inside a non-root part — a radio's indicator belongs in each `Radio`, not in the group |
| recursion | the emitter renders nested parts to any depth; one level and stop leaves a slider quietly missing most of itself |
| `before` | a radio's dot goes to the left of its label, which is the consumer's children — appending is right for a switch's thumb and wrong here |
| `logical` | `Dialog` takes children and options and renders nothing, so a className on it silently does nothing. Logical parts are re-exported untouched and the styling moves to the part that is an element |
| `forwardProps` | a slider's real focusable element is a hidden `<input role="slider">` inside the thumb; a name on the outer group does not name it |

The three compositions:

| Composition | Meaning | Components |
| --- | --- | --- |
| `single` | One element; the wrapper adds a class and a variant | Button, Input |
| `composed` | A fixed inner structure the wrapper renders itself | Switch, Checkbox |
| `compound` | Parts the consumer arranges; we export a styled wrapper each | Tabs |

Getting that distinction wrong is not cosmetic. Rendering a compound
component's parts takes away the arrangement that is the whole point of it;
exposing a composed component's parts invites arrangements that break its ARIA.

**The semantic layer had real gaps**, and only a second and third component
exposed them. A switch track and a checkbox box needed a *neutral fill* — not a
surface, which is a background, and not a border, which is an edge — and needed
control *dimensions*, which are not the same as gaps. Reaching into
`--at-neutral-7` or `--at-space-6` for those is a tier-1 escape, and the check
said so, seven times. The charter now emits `--at-fill`, `--at-fill-hover`,
`--at-fill-subtle`, `--at-control-sm|md|lg` and `--at-inset-hairline`, and
`--at-fill` is contrast-verified against the surface like any other UI colour.

### The bug that nearly got away

The dialog's root is a logical part with no class, so `tokens.css` emitted a
selector list beginning with a bare `.` — which is invalid CSS, and a browser
discards **the whole rule**. Every tier-3 token in it went undeclared. The
component rendered completely unstyled.

Every static check passed, because they read the text and the text does declare
those tokens. The typecheck passed. The rendered checks passed, because the
element existed and its (transparent) background happened to clear contrast
against the page.

Only looking at it caught it. There is now a `css-syntax` check that rejects an
empty class or id in a selector, with the fixture that reproduces this exact
bug — but the honest lesson is that **a check which validates text cannot tell
you the text is valid CSS**, and nothing in the tier-1 suite was asking.

### Four more bugs, all caught by a gate

- **`children` is not plain `ReactNode`.** UI SDK parts accept a render prop:
  `ReactNode | ((state) => ReactNode)`. A wrapper that composes a fixed inner
  structure cannot honour that, so it now narrows `children` explicitly rather
  than pretending to accept both. The typecheck gate caught it.
- **A hard-coded prop in a story template collided with a state's own.** Tabs
  set `defaultValue` in both, which is a duplicate JSX attribute and a compile
  error. States own their props now.
- **The contrast check measured text on elements that have no text.** A switch
  track and an unchecked checkbox render none, so it was comparing an inherited
  colour nothing paints against a background — twelve confident false P0s. It
  now skips elements with no text of their own.
- **The harness left the mouse where the last story put it.** A `focus-visible`
  story measured straight after a `hover` one was quietly measuring both. The
  pointer is parked away before every story.

And one that was my plumbing rather than the design: `checkSelector` existed in
the plan but was never passed to the rendered check, so Tabs was measured on its
*container* — where hover and focus genuinely do look identical. The check was
right; it was pointed at the wrong element.

### Three more from the new components

- **Chromium's dark-mode `ButtonFace` showed through a radio.** `.at-radio`
  renders as a `<button>` and the recipe never set a background, so the UA grey
  (`rgb(107,107,107)`) took over in dark and dropped the label to 3.1:1. Any
  part built on a native control has to reset `appearance`, `background` and
  `border` explicitly — the same family as the `color-scheme` bug from M1.
- **A slider's label went to the wrong element.** `aria-label` on the outer
  `role="group"` does not name the hidden `<input role="slider">` that actually
  takes focus, and axe said so on every story.
- **A focus ring on an element that never receives focus.** The slider's
  `:focus-visible` rule was on the thumb; focus lands on the input inside it.
  `:has(:focus-visible)` is what makes the ring follow the real focus.

**The checked Checkbox had no checkmark.** It was a blue box: state carried by
colour alone, which fails in greyscale and for colour-blind users, and which is
in our own anti-pattern catalogue. No automated check caught it — looking at the
gallery did. The indicator now carries a glyph.

### The interaction check

The gap named above — a dialog's portal, backdrop, focus trap and dismissal —
is now covered by a check that drives the component instead of looking at it.

```
$ atelier component charter.json "Dialog"
rendered  1 stories × 2 schemes · 0 finding(s)
behaviour dialog contract · 0 finding(s)
```

Contracts are keyed by the ARIA pattern a component claims, so the requirements
come from the pattern rather than from someone writing steps. Four are
registered — `dialog`, `tabs`, `radiogroup`, `slider` — and each ships a
fixture that renders correctly and behaves wrongly: a dialog with no trap and
no Escape, a tablist with three tab stops, a radio group built as N independent
buttons, and a slider that only responds to dragging. Every one of those passes
the markup, contrast and ARIA checks — a drag-only slider in particular has the
right role, the right bounds and the right `aria-valuenow`, and is simply inert
from the keyboard.

The real UI SDK components pass all three contracts, which is the strongest
evidence so far for the bet in [ADR-0002](adr/0002-ui-sdk-as-component-substrate.md):
the behaviour we are least able to verify by reading is behaviour the library
actually gets right.

**One bug, and it is the instructive kind.** The runner first *called* the
scenario rather than rendering it as a component, so any hook inside threw, the
page stayed blank, and the contract reported zero findings. It looked exactly
like a pass. A scenario that fails to mount is now a P0 in its own right, and a
missing scenario reports differently from a broken one.

**Why the real components pass** is worth naming: UI SDK's slider is a real
`<input type="range">`, visually hidden inside the thumb, so arrows, Home, End
and the clamping come from the platform rather than from someone remembering
to implement them. That is the substrate bet paying off in the least glamorous
possible way.

**Still uncovered:** `button`, `switch`, `checkbox` and `textbox` have no
contracts. Their keyboard behaviour is mostly native and mostly a single key,
which is why they are last rather than never — `switch` and `checkbox` at least
owe a Space-toggles check.

### What M2 does not have

**No agents.** This environment has no model API key, so `selectorAgent`,
`behaviourAgent`, `primitiveAgent` and `stylistAgent` are *not* built. Writing
four agent files that have never been run against a model would be guesswork
dressed as progress.

Instead the pass takes a **planner**: something that turns a brief into a
`ComponentPlan`. The deterministic planner is implemented and is what every
test and the demo above run on — the same role `charterFromBrief` plays for the
system pass. An agent-backed planner is one more implementation of that
interface, and the seam is where M3 adds it.

That choice has a real benefit beyond this constraint: the pipeline, the
emitters and every check are exercised on every commit with no model call,
which is the rule docs/07 sets out anyway.

**Five recipes, not sixty.** The catalogue and recipes cover Button, Switch,
Checkbox, Input and Tabs. For anything else the planner refuses and says why,
rather than emitting something wrong. The bespoke path — proven to work by hand
in M0 — has no deterministic planner at all, for the same reason: it cannot
invent a state machine.

### What M2 got wrong first

- **The emitter imported a named props type.** `ButtonProps` exists; Switch
  exports `SwitchOptions`; Checkbox exports none. A catalogue drift test caught
  it before it shipped, and the adapter now derives props with
  `ComponentProps<typeof Base>`, which is correct for all of them.
- **A component is several files, and the checker read one at a time.**
  `tokens.css` declares the tier-3 names, `button.css` uses them, so every
  legitimate reference was reported as a broken chain — 16 false P0s. The check
  context now carries the component's own token names.
- **The browser's default focus ring masked a real defect.** The
  focus-visible-vs-hover check compared full computed styles, and Chromium
  draws its own ring on a focused control, so two *identically authored* states
  looked different. The check now separates the UA ring from the author's
  styles, and reports "no focus ring of its own" as a distinct P1.
- **`outline-offset: 2px` was a token escape**, correctly. Focus-ring geometry
  is now `--at-focus-ring-width` and `--at-focus-ring-offset` in the charter, so
  a consumer can theme the ring without touching component CSS.

## M3 — The human in the loop (2 weeks)

- [ ] `criticAgent` as a Mastra scorer; the full rubric.
- [ ] Variant fan-out, P0 gate, recommendation.
- [ ] `chooseVariant` suspension; `refine` loop with its three-round cap.
- [ ] `packages/preview`: esbuild bundling into the sandboxed origin.
- [ ] `apps/studio`: session view, choice cards, live preview, resume.

**Exit criterion:** a person designs a combobox by making three choices, and the
result is better than what M2 produced unattended.

## M4 — A system, not a component (2 weeks)

- [ ] `systemPass`: three distinct looks, specimens, lock.
- [ ] Agent memory: decisions and rejected directions, scoped per project.
- [ ] Charter edit flow with the unaffected / advisory / breaking diff report.
- [ ] `scribeAgent` and generated `DESIGN.md`.

**Exit criterion:** build ten components for one charter and measure it — are
later components accepted with fewer rounds than earlier ones? If not, the
memory design is wrong and that is the thing to fix.

## M5 — Export beyond React and Web Components

- [ ] Capability probes for Vue, Svelte, Solid, Angular — rendering a fixture
      and asserting ARIA and keyboard parity with React.
- [ ] Emitters for those that pass.
- [ ] Per-framework export entries in the generated `package.json`.

M0 confirmed the packages exist and that the portability model works, so this is
no longer a research milestone. It is still a real one: the bug M0 found was
framework-specific prop timing, which is exactly where adapters differ, so each
probe should be expected to find something.

## Open questions

1. ~~Do the non-React adapters exist in a usable form?~~ **Answered by M0: yes.**
   All six are on npm and Web Components was verified by running it. Vue,
   Svelte, Solid and Angular still need their probes.
2. **How distinct can three charter proposals actually be?** Three variations of
   one idea is a failed system pass. If the model cannot reliably produce three
   genuinely different coherent looks, the system pass needs a different
   mechanism — possibly seeded archetypes rather than open generation.
3. **Is the LLM judge stable enough to drive a loop?** If the same variant
   scores 6 and 9 across runs, the refine loop is chasing noise. Needs
   measurement on a golden set before M3 ships. A sampled multi-judge consensus
   is the fallback.
4. **How much does a pass cost?** A dozen model calls, several on the most
   capable class. If a component costs more than an hour of the user's time is
   worth, the model assignment table is wrong.
5. **Where does the workspace live?** Local filesystem is assumed. A hosted
   version needs a different answer and it changes the security model.
6. **Is UI SDK's beta status survivable?** It is used for exactly the things
   that are hardest to replace. The contract test suite is the early warning;
   the fallback — our own primitive layer — is expensive and worth avoiding.

## Explicitly not planned

Figma sync, page composition, a hosted registry, React Native, visual drag-and-
drop editing. See [01 — Product](01-product.md) for why.
