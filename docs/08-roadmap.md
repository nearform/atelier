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

## M3 — The human in the loop ✅ *complete, 2026-12-02*

- [x] Variant fan-out, P0 gate, recommendation — `packages/pipeline`.
- [x] `chooseDirection` suspension; `refine` loop with its three-round cap.
- [x] `packages/preview`: esbuild bundling into the sandboxed origin.
- [x] `apps/studio`: session view, choice cards, live preview, resume.
- [x] The full rubric, behind a judge seam. **Not** a `criticAgent` — see
      "what M3 does not have", below.

**Exit criterion partly met.** A person designs a component by making a choice
between three real, checked options, in a browser, and the result is written to
their package. Whether it is *better than M2 produced unattended* cannot be
shown here, because the thing that would make it better is the judge, and this
environment has no model API key. What is finished is the loop around it.

```
$ atelier directions out/charter.json "Button: primary, secondary, ghost"
fan-out   3 directions · Button
gate      3 of 3 directions cleared
distinct  5 token(s) differ across 3 option(s)

→ grounded     Softened corners, standard control density, emphasis weight.
  quiet        Square edges, snug density, body weight, motion you do not notice.
  expressive   Full-round shapes, roomy padding, heading weight.

Grounded carries 0 advisory finding(s) and departs least from the charter's own
values (1 of 19 tokens changed). No tier-2 judge ran, so this is an ordering by
countable facts, not taste — the design decision is yours.
```

### A direction is not a variant

docs/04 called the decision `chooseVariant`. It is `choose-direction` in code,
because by M2 "variant" already meant something concrete: a button's primary,
secondary, ghost and danger, which live inside one plan and ship together. A
**direction** is a whole plan — one reading of the component, with its own
shape language, density, weight and motion, and all those variants inside it.
You choose a direction; you keep every variant. Two meanings of one word in one
payload is how a studio renders the wrong list.

Directions are **positions on ladders** rather than maps of token values
([ADR-0015](adr/0015-directions-are-ladder-positions.md)). Every rung is a
tier-2 token, asserted against the compiled charter — so `token-escape` holds
by construction rather than by the planner remembering. More importantly, the
refine loop needs to *move*: "rounder" is a step, and the top of the ladder is
a clamp the loop can detect and explain.

The charter gained a density axis for it — `--at-pad-snug-*` and
`--at-pad-roomy-*` — which is the same gap the switch and checkbox exposed for
sizes in M2. The token-chain test caught the first attempt reaching for an
`--at-space-5` that does not exist.

### Three ways the loop stops, and they are not the same

| Stop | What happened |
| --- | --- |
| Out of rounds | Three automatic rounds, the cap ([ADR-0011](adr/0011-bounded-refinement-loop.md)) |
| Out of scale | Every option is already as square as the radius ladder goes. Rounds remain; there is nowhere to go |
| Nothing to act on | "More like Stripe" is not a word this planner moves on, so it stops **immediately** rather than charging a round to re-render the same three options |

All three hand back a `refine-stalled` suspension carrying what was tried — a
question, not an error. Saying "the cap" for the second or third would be a
lie, and the user would act on it.

`accept-with-notes` is its own thing: this one, nudged, done — not another
round of three. And the notes box lists the words the planner acts on, because
one that silently ignores what you typed is worse than one that admits its
vocabulary.

### What the fan-out found out about itself

**All three directions clear the real accessibility gate** on Button, Input,
Switch and Tabs. Varying shape, density, weight and motion does not cost the
floor, which was not obvious beforehand.

**A Switch's three directions differ by one of seventeen tokens.** Its radius
is structural — a switch is a pill, and squaring it off makes it a checkbox —
and it has no padding or weight surface. Three near-identical cards is a worse
failure than showing two: it spends someone's attention on a decision that does
not exist, and teaches them the choices here are theatre. Distinctness is now
measured and said out loud, and directions that produce identical output
collapse to a single option.

### Tier 2 abstains

There is no model API key here, so the judge does not score. It **abstains** —
and `VerdictSchema` is a union with no scores on that arm, so there is no field
to read a fabricated 7 from ([ADR-0016](adr/0016-the-judge-abstains.md)).

That is not a stopgap, it is ADR-0008's own rule applied to ourselves: a
heuristic that scored "hierarchy" out of ten from things it can count would
read exactly like judgement and carry none. The recommendation ranks on
countable facts instead and says so, the studio heads it **"Listed first"**
rather than **"Recommended"**, and an abstention never clears the quality
floor — auto-acceptance requires a judgement, and without one the decision
belongs to the person.

### The sandbox, and a fixture that tries to break out

`packages/preview` builds each option into a document served from its own
origin, with a CSP that denies by default. Nothing is inlined, so `script-src`
and `style-src` are `'self'` rather than `'unsafe-inline'` — the difference
between a policy and a gesture.

The fixture is the point. `hostile/` runs code at module scope, fetches the
document's cookies to another host on mount, and reaches for
`window.parent.document`. It renders a perfectly ordinary button, which is
exactly why nobody would notice. Each attempt fails somewhere a test can see:

- The build never evaluates it — a canary set at module scope is still unset
  in the building process afterwards, and the hostile source sits inert in the
  output.
- The fetch is refused by `connect-src 'none'`, the page reports the violation,
  and Playwright sees zero requests leave.
- Framed from another origin, `window.parent.document` throws; framed from an
  origin the policy does not name, it never loads at all.

**The traversal test found a real hole in our own preview server.** It
stripped `..` segments before resolving, so `/../../etc/passwd` became
`previews/etc/passwd` — a different file from the one requested, served with a
200 and no sign anything was wrong. `normalize` does the same unaided, because
`/..` on an absolute path is just `/`. Treating the URL as relative to the root
is what makes the `..` survive to fail the containment check. Refuse; do not
quietly serve something else.

### What M3 does not have

**Still no agents.** `selectorAgent`, `behaviourAgent`, `primitiveAgent`,
`stylistAgent` and `criticAgent` are not built, for the same reason as in M2:
writing five agent files that have never been run against a model is guesswork
dressed as progress. What M3 added is the **seam** — a `Judge` interface with
the rubric already written as its instructions, and `planDirections` taking
directions as an argument. Both are one implementation away.

**No streamed progress.** The workflow writes progress lines to the run's
stream and nothing consumes them. For a three-direction rendered pass that is
thirty to sixty seconds of a studio saying "generating"
([ADR-0017](adr/0017-narrow-engine-api.md)).

**No elevation axis.** The obvious fifth direction axis, and the charter has no
elevation tokens to build it from.

### All eight patterns now have a behavioural contract

`button`, `switch`, `checkbox` and `textbox` were the four left behind. Their
keyboard behaviour being "mostly native and mostly one key" is what made them
easy to defer; it is not what makes them safe. Every fixture renders correctly,
passes axe, passes contrast, and is broken:

| Fixture | What it does |
| --- | --- |
| A div that thinks it is a button | Right role, right tabindex, a name, a focus ring, a click handler perfect with a mouse. Press Space and the page scrolls |
| A switch nobody is told about | No keyboard handling, and clicking slides the track via `data-checked` while `aria-checked` never moves. A mouse user sees it work; a screen reader is told "off" all session |
| A checkbox that only goes one way | Handles Space, updates `aria-checked`, ticks — and `setChecked(true)` where it meant `(v) => !v` |
| A div announced as a text field | `role="textbox"`, a tab stop, a label, a focus ring, no `contenteditable` |

Button activation is observed by listening for `click` rather than by asking
the component to report one: a real `<button>` synthesises it from both Space
and Enter, a div with an onClick never sees one. The discriminator needs no
cooperation from the thing under test, which is what makes it a contract
rather than a convention.

Writing the switch check found a hole in it: reading a missing `data-checked`
as *unknown* rather than *off* made the check silently inapplicable to the
commonest way of writing the bug — add the attribute when on, leave it off
otherwise, which is what this repo's own switch recipe does.

## M4 — A system, not a component ✅ *complete, 2026-12-02*

- [x] `systemPass`: three distinct looks, specimens, lock.
- [x] Agent memory: decisions and rejected directions, scoped per project.
- [x] Charter edit flow with the unaffected / advisory / breaking diff report.
- [x] Generated `DESIGN.md`. **Not** `scribeAgent` — see below.

**Exit criterion met.**

```
ten components, one scripted person, one fixed taste
  without memory : 3 3 3 3 3 3 3 3 3 3  (30 rounds)
  with memory    : 3 1 1 1 1 1 1 1 1 1  (12 rounds)
```

Later components *are* accepted with fewer rounds. The first costs full
price, because there is no history yet; everything after it is accepted on the
first offer. Run it with `pnpm --filter @atelier/engine measure`.

It is a **scripted person, not a human study**, and the one thing that keeps
it from being a tautology is the taste it scripts: full-round corners with
snug density and body weight is *not* one of the catalogue's three directions.
Quiet is square and snug, Grounded softened and standard, Expressive
full-round and roomy. No fixed catalogue can offer it, however many times it
is asked. Only a system that remembers can.

### The measurement found the bug it was for

The first run came back `3 1 3 1 3 1 3 1 3 1` — memory working, then
forgetting, then working, every other component.

The workflow rebuilt each direction's ladder position from a map keyed by the
**catalogue's** ids. A memory-derived option (`remembered`, `quieter`,
`bolder`) was not in it and fell through to `grounded`, so the project
recorded a decision nobody had made, which poisoned the median, which made the
next component miss, which recorded a real decision again. No unit test would
have caught it: every individual pass was correct. Candidates now carry the
rungs they were actually planned at, and the fallback is deleted rather than
corrected — there is no id left to look up wrongly.

### Open question 2, answered

> How distinct can three charter proposals actually be?

**Distinct enough, if what varies is declared and measured.** Each archetype
commits across five families at once — type, shape, space, colour, motion —
and `lookDistinctness` reports which ones actually moved. A set that moves
fewer than three says so above the cards; a set that moves none collapses to
one option, because three names for one design is not a choice.

Seen side by side the difference is not subtle: Instrument renders a 1.15 type
scale at 68ch with headings sitting close to body text; Editorial a 1.333
scale at 75ch on a **5px** grid. Both report all 46 contrast pairs passing,
because the charter-level gate is the compiler's own verification.

**Measuring it honestly took two attempts.** Comparing whole documents said
82% of declarations were shared, which looked damning and was the wrong
measurement twice over: tier 2 is *supposed* to be byte-identical across looks
(that is what naming roles is for), and the accent ramps are the user's brand,
which all three honour. On the values a look actually owns, 63–78% differ.
[ADR-0018](adr/0018-looks-are-seeded-archetypes.md) records the exclusions.

### The charter edit report

```
$ atelier charter diff out/charter.json edited.json --system out/sys-all
0 breaking · 8 advisory · 0 unaffected, from 38 moved token(s).

~ button    3 token(s) it points at moved (--at-brand-solid,
            --at-brand-solid-hover, --at-focus-ring). Every charter
            constraint still holds, but contrast and target size are
            measured in a browser — re-run it to re-verify.
```

The middle verdict is the one that matters. A tool that called every colour
change breaking would be disabled within a week; one that called it fine would
ship a button nobody can read. So the command exits non-zero **only** on
breaking, and can sit in a hook without crying wolf
([ADR-0020](adr/0020-charter-edits-have-three-verdicts.md)).

One thing it had to get right: tier 2 is a set of aliases, so comparing the
aliases would report "nothing changed" for a charter whose entire palette
moved. The diff resolves to the value that is actually painted, and there is a
test that would fail loudly if that regressed.

### DESIGN.md, and the lie it was telling

Written beside the package on every successful pass, so it cannot drift: no
sentence in it is not derived from a file beside it. It records what was
chosen **and what was passed over**, which is the column normally lost and the
one that explains why the system looks the way it does.

Writing it caught the document overclaiming. It said every component had been
"rendered in each colour scheme and driven against its ARIA contract" — while
the run that produced it had used `--skip-rendered`. The generated package now
records how it was actually verified, and the document reads that: with
rendering skipped it says in bold that contrast and keyboard behaviour are
unverified, and how to check them. The strong claim is made only by a run that
earned it.

### What M4 does not have

**Still no agents.** `charterAgent` and `scribeAgent` are not built, for the
same reason as M2 and M3. What exists is the seam: `runSystemPass` takes
`looks` whole as an alternative to archetypes, which is exactly what a
`charterAgent` produces, and `emitDesignDoc` writes the structure a
`scribeAgent` would write better prose into. Structure is the part that has to
be true.

**Memory converges, which is the same thing as narrowing.** After ten
decisions the offers sit in a one-step neighbourhood of a median. There is no
exploration term, and no way to ask for something genuinely different except
by editing the file.

**Memory is four integers.** It cannot record *why*, so someone who wants
roomy padding on a dialog and snug on a toolbar is averaged into neither.
Per-context memory is the obvious next thing.

## M5 — Export beyond React ✅ *complete, 2026-12-03*

- [x] Capability probes for **all five** non-React adapters — Vue, Svelte,
      Solid, Web Components and Angular — rendering a fixture and asserting
      accessibility and keyboard parity with React.
- [x] Emitters for every adapter with a component to emit: **React, Vue,
      Solid, Svelte and Angular**.
- [x] Per-framework export entries in the generated `package.json`.

```
            button        switch        tabs
react       ✓ reference   ✓ reference   ✓ reference
vue         ✓ 0 diff      ✓ 0 diff      ✓ 0 diff
svelte      ✓ 0 diff      ✓ 0 diff      ✓ 0 diff
solid       ✓ 0 diff      ✓ 0 diff      ✓ 0 diff
web         ✓ 0 diff      ✓ 0 diff      ✓ 0 diff
angular     ✓ 0 diff      ✓ 0 diff      ✓ 0 diff
```

Zero differences and zero contract findings across all six. **The ADR-0002
bet holds**, and it is now a checked claim with a negative control rather than
an assumption.

### What "the same component" means

Not the same HTML — Vue, Svelte and Solid each leave their own markers, and a
web component *must* wrap the real control in a host element. Parity is
measured on what assistive technology and a keyboard can tell apart: the
sequence of exposed nodes with their roles, slots, tab stops and `aria-*`,
plus the behavioural contract for the pattern the component claims
([ADR-0022](adr/0022-parity-is-the-accessibility-tree.md)).

Getting that definition right took two attempts. Comparing DOM paths reported
thirteen differences for web components; comparing a filtered skeleton still
did, because `<ui-tabs-tab>` carries `role="none"` — which *means* "I am not
in the accessibility tree". A parity check that counts a presentational
wrapper as a difference has misunderstood ARIA.

**The contracts became framework-agnostic as a side effect.** They built
selectors from our own class prefix, so they could only ever check our own
React output. They take a selector pair now, and the identical tablist
contract runs against all five adapters through `data-slot`. The refactor also
turned up `.at-switchinput[type="checkbox"]` — a selector that could never
match anything.

### Five emitters

The pass emits `react.tsx`, `vue.ts`, `solid.ts`, a set of `.svelte` files and
`angular.ts` from the same `ComponentPlan`, with export entries to match —
`@acme/ui/button`, `@acme/ui/vue/button`, and so on. Every peer but the core
is optional, because a package that ships five frameworks must not make a Vue
app install React to use a button. All eight components generate all five and
clear every gate.

Each one is rendered and compared against React's before it is believed. An
emitter is a separate promise from a probe: a probe says the *library* works,
an emitter says *our template* produces a correct component through it.

**Web Components stay probed and not emitted**, and that is a judgement rather
than a gap. There is no file to generate: a custom element is registered by
importing it, and the styling attaches to a class the consumer writes.

What each framework taught:

| | |
| --- | --- |
| Vue | Forwarding through untyped `attrs` typechecks until a part has a required prop. React derives its props from the primitive; Vue's wrapper cannot, so `<TabsTab>` without a `value` is caught at runtime rather than compile time |
| Solid | Reading a prop *is* the subscription, so spreading one produces a component that renders correctly and never updates again. Every forwarded value is a getter. Solid 2 also renamed `mergeProps`/`splitProps` to `merge`/`omit` and moved `JSX.Element` to `Element` |
| Svelte | A component is a file, so a compound component is four of them plus an index. `.svelte` cannot be typechecked by `tsc`, so the package ships a module shim and the components are verified by rendering them |
| Angular | Its adapter is directives, so ours is a component with an *attribute selector* attaching to the same host: `<button uiButton atButton>`. Two attributes rather than one, because `hostDirectives` would swallow every input the primitive declares. No `styleUrl` — Angular's JIT cannot fetch one, and the design system's CSS is global anyway |

### The bug a second non-React adapter found in the first

The plan stored a part's fixed markup — a checkbox's checkmark — as **JSX**,
which was invisible while React was the only consumer. Vue inserts it with
`innerHTML`, so `strokeWidth={2}` became a literal `strokewidth="{2}"` and the
tick rendered at the wrong weight in every generated Vue package.

**Nothing caught it, and the reason is the interesting part.** The glyph is
`aria-hidden`, so it is *correctly* absent from the accessibility tree the
parity check compares. The source checks read text rather than rendering it.
The rendered checks measure contrast and target size, and an `aria-hidden` SVG
has neither. It is the same shape as the M2 bug where a checked checkbox had
no checkmark at all — caught then only by looking.

Fixed markup is HTML now, inserted through each framework's own raw-HTML
mechanism, and parity has a second instrument: `compareDecoration` compares
the attribute *names* each adapter puts on each tag, which is exactly the
blind spot ([ADR-0023](adr/0023-decorative-markup-needs-its-own-instrument.md)).

### One flake, fixed at the cause

The suite had been exiting non-zero at random with every assertion passing.
The typecheck gate used `execFileSync`, blocking the event loop for the whole
of `tsc`, once per direction — back to back that starved the test worker's
progress channel until vitest gave up on it. The rest of the pipeline was
already async; this was the one place that was not.

### What the typecheck gate caught, twice

Four of eight components failed the first Vue template. Forwarding everything
through Vue's `attrs` — `Record<string, unknown>` — typechecks for a component
with no required props and fails for Tabs, RadioGroup and Slider, which have
them. Then Slider alone failed again, because its nested thumb and track have
required props too and the first fix only covered the wrapper.

That is a real difference between the two adapters, and worth naming rather
than hiding: React derives its props from the primitive, so a `<TabsTab>`
without a `value` is caught at compile time; Vue's wrapper forwards an untyped
bag, so the primitive catches it at runtime instead. Inheriting the base's
`props` object was tried and abandoned — several of UI SDK's Vue components
are typed without it even though they have it at runtime.

The gate now resolves Vue as well as React. A gate that checks the React file
and waves the Vue one through is not a gate.

### `adapter-parity`, pointed at our own output

The probes prove UI SDK's adapters agree with each other. A second suite
proves the two files *this product writes* agree — generated, rendered side by
side, compared the same way. That is where the interesting mistakes are: a
dropped nested part, a class overwritten instead of merged, a variant
attribute on the wrong element. Every one of those typechecks.

### The package.json that ate itself

The generated `package.json` is merged rather than replaced, so a second
component does not drop the first. The merge read every export key back as a
component name — which was correct until the export map gained one entry per
component *per framework*. Then `./vue/button` became a component called
`vue/button`, which emitted `./vue/vue/button` on the next run.

Eight components and a few regenerations later: **145,629 keys and 19MB**, in
the one file nobody opens until they publish. It reads only bare entries now —
49 keys, 3.5K — with a test that regenerates twice and asserts the map does
not grow.

Worth noticing that nothing else would have caught it. Every gate passed on
every run: the components were correct, the CSS was correct, the adapters
rendered. The *package* was quietly becoming unusable, and no check in the
suite looked at it.

### Angular, and an estimate that was wrong

This milestone twice recorded that Angular was too expensive to probe: *"a
toolchain an order of magnitude heavier than the others put together"*. That
was an estimate, asserted without being tested, and it was wrong. Angular was
probed the next day and **passed on the first attempt** — including the tabs
contract, so roving focus, arrow traversal and disabled-tab handling are
identical to React's.

Two things the estimate missed:

**The adapter ships directives, not templated components.** `[uiButton]` goes
on a `<button>` the consumer writes. There is no component template inside the
library to compile, so the expensive part of an Angular build never arises.

**zone.js was never needed.** Angular 21 runs zoneless;
`provideZonelessChangeDetection()` is one line in the fixture.

What it does cost is bundle size: about 2MB against Vue's 400kB, nearly all of
it `@angular/compiler`. The package is published in Angular's partial format
(`ɵɵngDeclareDirective`), which links either ahead of time through Angular's
babel linker or at runtime through the JIT compiler. The probe harness takes
the runtime path because it is one import rather than a babel pipeline; a
consumer would link ahead of time with Angular's own build and pay none of it.

~~**No Angular emitter yet**, and that is a real decision rather than a
leftover. The other four adapters are components that wrap a primitive, so one
template shape produces all of them. Angular's are directives that attach to an
element the consumer writes, so the styling layer would be a *directive* too —
a different shape of output, closer to the Web Components case than to the
other four. Worth doing, and worth doing deliberately.~~

> **Corrected 2026-12-03.** The emitter was written the same day, and the
> paragraph above was wrong twice over — which is the second time this section
> has recorded an untested Angular estimate that did not survive contact.
>
> The output is not a directive. It is a `@Component` with an **attribute
> selector**, `[atButton]`, `standalone`, `ViewEncapsulation.None`, styling
> through `host`, and `<ng-content />` for children:
>
>     <button uiButton atButton>…</button>
>
> The primitive's directive and ours sit on the same element the consumer
> writes, each doing one job — behaviour and styling. That is *closer* to the
> other four adapters than the estimate claimed, not further: it is the same
> plan, the same parts, the same classes and data attributes, expressed in
> Angular's syntax. `EMITTED_ADAPTERS` is now five.

## M6 — A library you can look at ✅ *complete, 2026-12-03*

- [x] Permanent navigation: a sidebar indexing every generated component.
- [x] A component page with **Canvas**, **Code** and **Tokens**.
- [x] Stories driven from the bundle, over the sandbox protocol.
- [x] A light/dark control that actually moves design tokens.
- [x] Four read-only engine routes serving the system on disk.

Until this milestone the output of a pass could only be inspected by opening
`out/system/src/<name>/index.html` on the preview origin, one file at a time,
with no index and no way to read the source. Eight components existed and
nothing showed them. See
[ADR-0024](adr/0024-the-studio-is-a-library-browser.md) for why the answer is
an inspector of our own rather than Storybook — chiefly that Storybook assumes
one framework and the whole point of this output is that it ships five.

### The control that did nothing

The light/dark toggle was the first thing in the project to *set* a colour
scheme rather than emulate one, and it did nothing at all. The charter emits
dark rules keyed on `data-scheme`; the sandbox wrote `data-theme`. They had
never agreed, in any milestone.

Every check was green and every check was looking elsewhere. Each package is
self-consistent and tested as such. The rendered checks do exercise both
schemes — through Playwright's `colorScheme` emulation, which drives the
**media query**, and that arm was correct, so contrast and target size were
measured correctly in both schemes throughout. No package imported both sides,
so nothing was positioned to compare them.

Consequence: for five milestones every preview rendered in whatever scheme the
viewer's OS was set to, and no stated choice could override it.

The fix names the attribute once in `@atelier/contracts` and tests the
agreement from `@atelier/pipeline`, which already depends on both — by reading
the emitted CSS and the sandbox document and comparing what each one uses,
*not* by comparing either to the constant. Run against the old code, two of its
three assertions fail. See
[ADR-0025](adr/0025-a-contract-between-strangers-needs-a-name.md).

### The height that only went up

The sandbox reported `document.documentElement.scrollHeight`, which is floored
by the viewport. A frame sized to a tall story therefore never reported a
shorter one, and the canvas kept the tallest height any story had needed. It
measures the body's box now, and the `ResizeObserver` watches the body rather
than `documentElement` — the latter does not change when content shrinks below
the viewport, so the shrink never fired either.

### What M6 does not have

Nothing in the studio **writes**. The inspector is a window, not a workbench:
you cannot edit a component's charter, re-run a single component, or accept a
refinement from its page. One system directory is served at a time, chosen by
`ATELIER_SYSTEM_DIR`, so comparing two fan-out options side by side still
means two processes. There is no search, no keyboard navigation between
components, and no syntax highlighting in the code tab.

The studio also now depends on the engine for every page, including the
library index. It says so when the engine is down rather than rendering an
empty library, but the coupling is new and real.

## M7 — The inspector becomes a workbench ✅ *complete, 2026-12-03*

- [x] A **Refine** tab per component: the revision vocabulary, the ladders,
      and what a note would do — shown before anything runs.
- [x] A **Charter** page: thirteen values across the five families, with the
      three verdicts computed before the save.
- [x] A planning twin for every write, so `apply` is never a guess.
- [x] The package carries the charter that produced it.
- [x] A direction records *where on the ladders it sits*, not only its name.

M6 ended by saying what the studio could not do: *"Nothing in the studio
writes."* Two capabilities had existed in the pipeline since M3 and M4 with no
way to reach them — the revision vocabulary, and the three-verdict edit report
— and the vocabulary's own source comments that the studio should show what it
understands, describing a notes box nobody had built.
[ADR-0026](adr/0026-the-studio-writes.md)

### The charter beside the package was the wrong charter

The workbench needs the rules a package was built from, and a generated
package did not carry them: `tokens.css` is the compiled charter and
compilation is one-way. So the engine looked beside the package — and on this
project's own output it found one with the same system name, the same brand,
and **a different type scale**.

Nothing had ever compared them. Refining one component against it would have
given that component a different type scale from the other seven, silently.
The check that found it is three lines: compile the charter, compare to
`tokens.css`.

The fix is two parts. A pass now writes `charter.json` into the package, so a
package is self-describing. And the engine reports three verdicts rather than
two, because *matches* and *differs* is not enough:

| Verdict | Meaning | Refining |
| --- | --- | --- |
| `matches` | compiles to exactly these tokens | allowed |
| `ahead` | the package's own charter, edited since | allowed — applying is how it catches up |
| `foreign` | found beside the package, never built it | refused |

The first version had only two and **deadlocked on the first real use**:
saving a charter edit made the charter differ, which blocked the refinement
that would have applied it. The two differing cases are byte-identical; what
separates them is where the file was found, which only became a reliable
signal once a pass started writing the charter into the package.
[ADR-0027](adr/0027-a-package-carries-its-own-charter.md)

### A direction that recorded its name and not its position

`applyDirection` recorded `{ id, label, rationale }` on the plan and dropped
the `rungs`. `meta.json` therefore said a component was *Expressive* without
saying what Expressive was.

That reads as complete to everything that only displays it. The first thing to
*compute* from it added 1 to `undefined`, produced `NaN`, serialised it as
`null`, and took the page down — visibly, in the browser, one click after the
feature was built.

Two things made it invisible beforehand. The engine's `ComponentSummary` type
declared `direction` without `rungs`, so the type was wrong in the same way as
the data. And `planRefinement` bridged the two with `as unknown as Direction`
— a cast that switches off checking at precisely the boundary where the shape
was wrong. It now validates, and a direction without usable rungs is treated
as no direction and said so in words.

**The pattern, for the third time.** ADR-0023 found decorative markup that no
check could see. ADR-0025 found two packages that never agreed on an attribute
name. This milestone found a charter that was never compared and a field that
was never computed with. In every case the data was *displayed* correctly and
had never been *used*. Showing a value proves almost nothing about it.

### A parameter that looked wired and was not

The first version of the workbench threaded `memoryPath` from the engine's
startup, through the server options, into `applyRefinement`, into
`runComponentPass` — which only *reads* memory, to fill in `DESIGN.md`'s
decisions table. Nothing wrote.

Every surface agreed it was working. The engine logged `memory <path>` on
startup. The option existed at every layer and was passed at every layer.
`DESIGN.md` rendered its Decisions heading. Eight refinements were applied
through the studio and the project learned nothing from any of them, which was
only visible by opening the file afterwards and finding it absent.

A refinement is now recorded as a decision — the component, the rungs, and the
notes that produced them — and `DESIGN.md`'s decisions table fills in. A
*refused* refinement records nothing, which has its own test.

### One decision, one outcome

M7's first version was per-component, and its own "what this does not have"
said so: *one component at a time*. Making the library coherent then meant
applying the same direction eight times by hand, and the result looked right
only because the same choice was made eight times without a mistake.

The guarantee was the real problem. A pass is atomic *per component*; run
eight times, that is worth much less than it sounds. A failure on the seventh
leaves six moved and two not, with every individual pass reporting success.

`refineSystem` stages every component — through every gate — and writes
nothing unless all of them clear. The test asserts it as bytes: snapshot the
package, run a refinement where one component cannot be planned, snapshot
again, and require the two to be identical. The studio's **Refine system**
page shows what would happen to each component first: how many move, how many
are already there, and which have no ladder position to move from.
[ADR-0028](adr/0028-atomicity-follows-the-decision.md)

### DESIGN.md was always missing the decision that rewrote it

The pass writes `DESIGN.md` from project memory; the refinement recorded its
decision *afterwards*. So the document a refinement had just rewritten was
missing that refinement — off by exactly one, every time, in a file whose
whole purpose is to record what was chosen and why.

Found by reading it: memory held eight decisions and the table listed seven.
The system route records before it commits; the single-component route
rewrites the document after saving.

### What M7 does not have

Applying a refinement holds an HTTP request open for several seconds — longer
for a system-wide one — and it should be a run with an id, like every other
pass. There is no undo: the charter keeps a
single backup, a regenerated component keeps nothing, and the honest answer —
version control — is not said loudly enough in the product.

The thirteen editable charter fields are a declared table, not the schema. The
other ninety-odd values are editable in the file, which the page says, and
nothing in the studio will ever offer them.

### The library, scored

Every component carries a tier-2 baseline as of 2026-12-04, written into its
`meta.json` by `pnpm --filter @atelier/engine rebuild-library -- --judge`.
Eight calls, $0.2695.

| | score | h | c | c | clears the floor |
|---|---:|---|---|---|---|
| button | 72 | 8 | 7 | 7 | **yes** |
| tabs | 71 | 8 | 8 | 6 | no |
| checkbox | 62 | 7 | 6 | 6 | no |
| switch | 62 | 7 | 6 | 6 | no — was **26** before [ADR-0033](adr/0033-the-proportion-is-the-component.md) |
| input | 57 | 7 | 5 | 6 | no |
| slider | 56 | 6 | 6 | 5 | no |
| dialog | 43 | 4 | 4 | 5 | no |
| radio | 36 | 5 | 3 | 4 | no |

Every one of them cleared tier 1. **Seven of eight are below the quality floor
of 7 that their own charter sets**, and until this table existed nobody could
have said so. That gap — between passing every check we wrote and being any
good — is what the two-tier gate was built to make visible, and this is the
first time it has been visible.

The Switch was 26 and is 62, from one token: its track was 32 × 24, so the
thumb had eight pixels to travel and the control read as a rounded square. No
deterministic check was ever going to catch that, and
[ADR-0008](adr/0008-two-tier-critique.md) says it should not try.

`radio` and `dialog` have had no work.

## Open questions

1. ~~Do the non-React adapters exist in a usable form?~~ **Closed by M5.**
   React, Vue, Svelte, Solid and Web Components render the same primitive with
   an identical accessibility tree and pass the same behavioural contracts.
   Angular alone is unprobed, and the roadmap says what probing it would cost.
   [ADR-0022](adr/0022-parity-is-the-accessibility-tree.md)
2. ~~How distinct can three charter proposals actually be?~~ **Answered by M4:
   distinct enough, if what varies is declared and measured.** Seeded
   archetypes moving five families at once, with the distinctness checked
   rather than claimed. Whether a *model* can reliably produce three coherent
   looks is still open — but the check that would catch it failing now exists
   either way. [ADR-0018](adr/0018-looks-are-seeded-archetypes.md)
3. ~~Is the LLM judge stable enough to drive a loop?~~ **Measured 2026-12-03:
   yes, on this evidence.** `pnpm --filter @atelier/engine judge 5` generated
   and rendered a Button, then put the same 30 captured states to
   `claude-opus-5-5` five times:

   | axis | min | max | mean | spread |
   |---|---|---|---|---|
   | hierarchy | 7 | 7 | 7 | **0** |
   | clarity | 6 | 6 | 6 | **0** |
   | craft | 6 | 6 | 6 | **0** |
   | score | 62 | 63 | 62.4 | 1 |

   Zero spread on all three axes that the accept/refine decision reads; the
   composite moved by a single point. ADR-0008's condition is met and the
   sampled multi-judge consensus stays held back rather than built.

   **One measurement, one component, one direction.** It says the judge does
   not wobble when asked the same question twice. It does not say the judge is
   *right*, and it does not cover a variant sitting exactly on the floor — the
   case where a one-point move still flips the decision. Re-run it on a
   borderline component before trusting the loop near the boundary.
   [ADR-0021](adr/0021-the-judge-is-wired.md)

   **Extended 2026-12-03, now that refinements are judged.** Stability says
   the judge gives the same answer to the same question. The question it had
   never been asked is whether it gives a *different* answer to a different
   component. `pnpm --filter @atelier/engine refine-score` walks a Button up
   the radius ladder, judging each rendering:

   | step | rungs | score | movement |
   |---|---|---|---|
   | 1 | radius 1 | 56 — h6 c5 c6 | *no earlier record* |
   | 2 | radius 2 | 56 — h6 c5 c6 | 56 → 56 (0) held |
   | 3 | radius 3 | 60 — h7 c5 c6 | 56 → 60 (**+4**) |

   One rung of radius moved nothing; the second moved the composite four
   points, on **hierarchy** — which is not the axis a corner radius belongs
   to. So the judge is stable *and* near the bottom of its resolution for a
   single-axis nudge. A loop driven on this signal would spend $0.03 a step
   to learn nothing most steps, which is an argument against automating the
   refine loop on tier 2 rather than for it.
   [ADR-0030](adr/0030-a-score-travels-with-the-component.md)
4. ~~How much does a pass cost?~~ **Measurable since 2026-12-03, and partly
   measured.** Every model call is written to `model_call` with the four rates
   used to price it; `pnpm --filter @atelier/engine cost` and the studio's
   Cost page read it back. [ADR-0029](adr/0029-a-rate-is-recorded-with-the-call.md)

   On three judge calls against a Button with 30 captured states: **~$0.036
   per judge call**, ~2.1k input and ~1.2–1.5k output tokens, with **output
   about 76% of the cost**. A component pass judges each surviving direction,
   so a three-direction pass is roughly $0.11 — well under an hour of anyone's
   time, which answers the question as it was posed.

   Two things the first reading turned up that the question did not anticipate.
   The rubric was **not cached** although it is byte-identical on every call;
   marking it cacheable took four lines and now takes 66% off the input half of
   a call. And the expensive half is *output*, thinking included — 76% before
   caching, 81% after — so the sampler's premise, that cost is governed by how
   many screenshots are sent, is the wrong end of it.

   ~~Caching is the single biggest lever.~~ **Corrected 2026-12-03 once it was
   measured:** caching is worth about **14% of a steady-state call**, and a
   perfect cache would reach about 19%. The remaining four fifths is output, so
   the lever that matters is effort. The claim was written before anything
   measured it and shipped in two readers; the shares are now computed from the
   rows rather than asserted in prose.

   Still unmeasured: a full `componentPass` end to end, and a `systemPass`.
   Both are now one query away from an answer.
5. **Where does the workspace live?** Local filesystem is assumed. A hosted
   version needs a different answer and it changes the security model.
6. **Is UI SDK's beta status survivable?** It is used for exactly the things
   that are hardest to replace. The contract test suite is the early warning;
   the fallback — our own primitive layer — is expensive and worth avoiding.
7. ~~Is the judge shown enough of the component to judge it?~~ **No, and
   fixed 2026-12-04.** Opened the day before by the refinement measurement,
   which did not set out to ask it: the judge gave the same reason three times
   out of three, in different words — only the default state was rendered, so
   hover, focus, pressed and disabled *"cannot be judged as designed"*.

   Two mistakes of ours, compounding. `selectStories` treated a coverage
   problem as a ranking problem: four variants in two schemes is exactly eight
   resting shots, so an eight-picture budget was full before the first hover,
   and a Switch lost `on` entirely. And `renderPrompt` never said how much had
   been left out, so a judge handed eight pictures had no way to tell a
   four-state component from a forty-state one.

   The sampler now covers the matrix — every variant at rest in both schemes,
   every other state in both schemes, neither goal allowed to starve the other
   — the budget is sixteen, and the prompt says what the judge is not being
   shown. Re-measured on the identical renderings:

   | rungs | old sampler | new sampler |
   |---|---|---|
   | radius 1 | 56 — h6 c5 c6 | **63** — h7 c6 c6 |
   | radius 2 | 56 — h6 c5 c6 | **62** — h7 c6 c6 |
   | radius 3 | 60 — h7 c5 c6 | **62** — h7 c6 c6 |

   **Cost: $0.0009 a call** — 673 to 907 uncached input tokens, about 29
   tokens a screenshot, on a $0.034 call. The complaint disappeared and
   specific findings replaced it. The spread across three renderings fell from
   4 points to 1, which means the +4 recorded under question 3 was the
   sampler's artifact: the argument against driving a refine loop on tier 2
   gets *stronger*.
   [ADR-0031](adr/0031-the-sampler-covers-the-matrix.md)
8. ~~Nothing styles `:active`.~~ **Fixed 2026-12-04, the day it was found.**
   The judge found it in its first look at a pressed button: *"hover and
   active are visually identical in both schemes, so press feedback is not
   visible."* True — zero `:active` rules in the emitted CSS and none in the
   templates. The catalogue declared the state, the renderer captured it,
   nothing styled it, and no check asked.

   Fixed in all three layers: the charter compiles
   `--at-{accent}-solid-active` (ramp step 11, contrast-measured like its two
   neighbours), the Button recipe styles `:active` per variant after the
   `:hover` rule, and a new `pressed` check at severity 1 fails a component
   that renders a press identically to the state it is pressed from. Re-scored
   on the same renderings, the mean moved 62.3 → 64.7 and the complaint
   disappeared. [ADR-0032](adr/0032-a-press-has-to-show-something.md)

   The lasting point is not the fix. There was a check that focus-visible
   differs from hover and nobody wrote its twin; the gate is a list of
   questions somebody thought to ask, and tier 2 is the thing that asks the
   ones nobody thought of. That is the first time the judge has paid for
   itself in a way tier 1 could not have.
9. **Should pressed darken in both schemes?** Opened 2026-12-04 by the fix
   above, criticised in the same three calls that measured it: *"the
   dark-scheme danger active state moves in the opposite direction from
   light"*, and it *"lightens to a washed salmon that reads less pressed than
   hover."*

   Checkable, and true. Light runs `#d33a3c` → `#c3292e` → `#ad2227`, darker
   at each step, so a press reads as pushing in. Dark runs `#e24947` →
   `#f25855` → `#fd6f69`, lighter at each step with chroma falling from 0.19
   to 0.175, so a press reads as *more hovered*.

   The direction is inherited rather than chosen: `--at-surface-active` has
   pointed one step further along from hover since the first compiler. Making
   pressed darker in both schemes means a semantic token whose ramp
   *direction* depends on the scheme, which breaks the property the token
   architecture rests on — the ramp values change between schemes, the
   semantic names pointing at them do not. A real decision with a real cost,
   resting so far on one model's phrasing.

## Explicitly not planned

Figma sync, page composition, a hosted registry, React Native, visual drag-and-
drop editing. See [01 — Product](01-product.md) for why.
