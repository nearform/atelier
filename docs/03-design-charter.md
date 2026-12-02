# 03 — The Design Charter

The charter is the design rules, written down in a form a machine can check and
an agent can reason about. Every component pass is governed by it. It is the
only shared context between components, and therefore the only thing making the
system a *system* rather than forty unrelated components.

## Three kinds of rule, kept apart

Mixing these is the mistake that makes design tooling useless. They have
different enforcement, different authors and different failure modes.

| | **Constraints** | **Preferences** | **Tokens** |
| --- | --- | --- | --- |
| What | Hard limits | Taste, direction | Resolved values |
| Example | `contrast.normalText ≥ 4.5` | `"shape": "softly rounded, never pill"` | `--at-radius-control: 8px` |
| Who writes it | The team, once | The user, in words | **Nobody — compiled** |
| Enforced by | A check that fails the build | An agent that is steered by it | A compiler |
| Violation means | **Bug.** Blocks accept | Drift. Flagged, discussed | Impossible by construction |

**Constraints are non-negotiable and machine-checked.** An agent cannot talk its
way past a contrast ratio.

**Preferences are prose, and that is correct.** They exist to steer a language
model, and a sentence steers one better than an enum. `"dense, but never
cramped — this is a tool people use for six hours a day"` carries information no
schema field can.

**Tokens are derived.** The user never hand-writes a token value. They state
intent; the compiler produces values. This is the decision that keeps a system
coherent — see [ADR-0006](adr/0006-tokens-as-compiled-artifact.md).

## Charter structure

`charter.json`, validated by Zod in `packages/charter`. Abridged:

```jsonc
{
  "version": 3,
  "name": "Northwind",
  "intent": {
    // Preferences. Prose. Read by agents, never parsed.
    "voice": "Confident and plain. A tool for professionals, not a product tour.",
    "shape": "Softly rounded. Controls 8px, cards 12px. Never pills, never sharp.",
    "density": "Dense but not cramped — six-hour sessions, lots of tabular data.",
    "motion": "Quick and unremarkable. Things settle, they do not bounce.",
    "references": ["Linear's restraint", "Stripe's form craft"],
    "avoid": ["purple gradients", "glassmorphism", "oversized hero type"]
  },

  "typography": {
    "families": {
      "sans": { "stack": ["Söhne", "system-ui", "sans-serif"], "role": "ui+body" },
      "mono": { "stack": ["Berkeley Mono", "ui-monospace"], "role": "code+numeric" }
    },
    "baseSize": 16,
    "scale": { "ratio": 1.2, "steps": [-1, 0, 1, 2, 3, 4, 5] },
    "lineHeight": { "body": 1.55, "heading": 1.15, "control": 1.0 },
    "measure": { "min": 60, "max": 75, "unit": "ch" },
    "weights": { "body": 400, "emphasis": 500, "heading": 600 }
  },

  "color": {
    "mode": "oklch",
    "neutral": { "hue": 250, "chroma": 0.006, "steps": 12 },
    "accents": {
      "brand":   { "hue": 243, "chroma": 0.17 },
      "positive":{ "hue": 150, "chroma": 0.14 },
      "critical":{ "hue": 25,  "chroma": 0.19 }
    },
    "schemes": ["light", "dark"]
  },

  "space": { "base": 4, "steps": [0,1,2,3,4,6,8,12,16,24,32,48,64] },
  "shape":  { "control": 8, "card": 12, "surface": 16, "full": 9999 },
  "elevation": { "levels": 3, "style": "shadow-only" },
  "motion": {
    "durations": { "instant": 80, "fast": 150, "normal": 220 },
    "easing": { "standard": "cubic-bezier(0.2, 0, 0, 1)" },
    "reducedMotion": "respect"
  },

  "constraints": {
    "contrast": { "normalText": 4.5, "largeText": 3.0, "nonText": 3.0 },
    "targetSize": { "min": 24, "comfortable": 44 },
    "focusVisible": "required",
    "allowedUnits": ["rem", "%", "ch", "px-for-borders-only"],
    "tokenEscapes": "forbidden",
    "qualityFloor": { "hierarchy": 7, "clarity": 7, "craft": 7 }
  }
}
```

`version` increments on every accepted edit. Components record the charter
version they were generated against in their `meta.json`, which is what makes a
later "this component predates the type-scale change" report possible.

## Tokens are compiled, in three tiers

```
  charter.json
       │
       │  packages/charter — the compiler
       ▼
┌─────────────────────────────────────────────────────────────┐
│ TIER 1 · primitive        the raw scales                    │
│ --at-neutral-1 … --at-neutral-12                            │
│ --at-brand-1 … --at-brand-12                                │
│ --at-size-0 … --at-size-12     --at-text--1 … --at-text-5   │
│                                                             │
│   Components must NEVER reference these.                    │
└─────────────────────────────────────────────────────────────┘
       │  mapped by role, per colour scheme
       ▼
┌─────────────────────────────────────────────────────────────┐
│ TIER 2 · semantic         meaning, not value                │
│ --at-surface   --at-surface-raised   --at-surface-sunken    │
│ --at-text      --at-text-muted       --at-text-on-accent    │
│ --at-border    --at-border-strong    --at-focus-ring        │
│ --at-radius-control   --at-gap-tight   --at-duration-fast   │
│ --at-fill      --at-control-md       --at-width-md          │
│ --at-pad-snug-x  --at-pad-control-x  --at-pad-roomy-x       │
│                                                             │
│   Components MAY reference these.                           │
└─────────────────────────────────────────────────────────────┘
       │  per component, generated with the component
       ▼
┌─────────────────────────────────────────────────────────────┐
│ TIER 3 · component        the override seam                 │
│ --at-button-bg: var(--at-brand-9)                           │
│ --at-button-fg: var(--at-text-on-accent)                    │
│ --at-button-radius: var(--at-radius-control)                │
│                                                             │
│   Component CSS references ONLY tier 3.                     │
│   Consumers theme by overriding tier 3 — no CSS surgery.    │
└─────────────────────────────────────────────────────────────┘
```

> **Steps 9–10 are not part of the ramp.** They are the *solid family* and
> carry the brand's own lightness, so step 11 can sit between them by
> luminance. Our first invariant asserted one monotonic run from 1 to 12; it
> was simply wrong about what a palette is. The real invariants are: 1–8
> monotonic, 10 further than 9, 11 further than both 8 and 10, 12 further than
> 11. ([M1](09-m0-findings.md) and `packages/charter`'s `checkRamp`.)

> **Tier 2 has grown three times, and always for the same reason.** A
> component reached past it, the `token-escape` check said so, and the gap was
> real rather than the component being careless. M2 added neutral *fills* and
> control *dimensions* — a switch track is neither a surface nor a border, and
> a track height is not a gap. M3 added a **density ladder**,
> `--at-pad-snug-*` and `--at-pad-roomy-*`, because three design directions for
> one component differ most visibly in how much air a control carries, and
> reaching into `--at-space-N` for it is the same tier-1 escape in new clothes.
>
> Growing tier 2 when a real need appears is the system working. Letting a
> component reach into tier 1 "just this once" is the system ending.

Three rules, each a check in `packages/critic`:

1. **A literal value in component CSS is an error.** No `#1a1a1a`, no `12px`
   outside a border width, no `200ms`. The check is a parse of the emitted CSS;
   any literal not on an allowlist fails. This is the single most valuable check
   in the system because it is the one that cannot be argued with.
2. **A component may only reference its own tier-3 tokens.** Reaching into tier 1
   from a component is how a system quietly stops being themeable.
3. **Every tier-3 token resolves to a tier-2 token, which resolves to tier 1.**
   The chain is verified at compile time, so a typo is a build failure rather
   than a silently transparent background.

### Editing a charter

A charter is edited constantly, and everything already generated was compiled
from the old one. The useful question is never *what changed* — nobody can act
on `shape.control: 8 → 14` — but **which components do I have to look at
again**. So `atelier charter diff` classifies each generated component by what
it actually points at:

| Verdict | Meaning | What to do |
| --- | --- | --- |
| `unaffected` | Nothing it references moved | Nothing |
| `advisory` | Something moved; every charter constraint still holds | Re-run it — contrast and target size are measured in a browser |
| `breaking` | A token it depends on is gone, or the charter fails its own verification | It cannot be regenerated as it stands |

The middle verdict is the one that earns the report its place. A tool that
called every colour change breaking would be switched off within a week; one
that called it fine would ship a button nobody can read. The command exits
non-zero only on `breaking`. See
[ADR-0020](adr/0020-charter-edits-have-three-verdicts.md).

Dependencies are read from each component's own `tokens.css`, so the report
describes the package on disk rather than what the generator believes it
emitted. And the diff resolves aliases before comparing: tier 2 is a set of
aliases, so comparing *them* would report "nothing changed" for a charter
whose entire palette moved.

### Why dark mode is free

Tier 2 is defined once per colour scheme. Tier 3 and all component CSS point at
tier 2 and therefore never mention a scheme. Adding a third scheme — high
contrast, say — is a tier-2 mapping and nothing else changes.

```css
:root                        { --at-surface: var(--at-neutral-1);  --at-text: var(--at-neutral-12); }
:root[data-scheme="dark"]    { --at-surface: var(--at-neutral-12); --at-text: var(--at-neutral-1);  }
@media (prefers-color-scheme: dark) {
  :root:not([data-scheme="light"]) { --at-surface: var(--at-neutral-12); --at-text: var(--at-neutral-1); }
}
```

## Colour: perceptual, generated, verified

Palettes are authored in **OKLCH**, not hex. The user picks a hue and a chroma;
the compiler generates the twelve steps by walking lightness on a curve.

Three consequences that matter:

- **Steps are perceptually even.** Walking lightness in sRGB hex gives you steps
  that look bunched in the midtones. In OKLCH they do not.
- **Steps that carry a contrast requirement are solved against it, not chosen.**
  Steps 8, 11 and 12 are found by binary search against step 1 — the lightest
  value that still clears the target. A hand-picked lightness is a guess that
  happens to work for one hue in one scheme; solving works for every hue in
  every scheme, and removes the hand-tuning pass that generating a palette
  exists to avoid.
- **Contrast is predictable, then verified anyway.** The compiler computes the
  real WCAG ratio for every semantic pair it emits and fails the build if a pair
  used for text misses the charter's constraint. Predictable is not the same as
  correct, so we check — and M1 found two genuine bugs this way that no amount
  of careful curve-picking would have caught.
- **Neutrals are tinted by construction.** `neutral.chroma` defaults to `0.006`
  and the compiler refuses `0`. Pure grey next to a saturated brand colour reads
  as dirty; a neutral carrying a trace of the brand hue reads as intentional.
  This is Impeccable's rule and it is right.

Hex is accepted as *input* — people have brand guidelines — and converted on the
way in. The charter stores OKLCH.

## Typography: a scale, a measure, and two line heights

- **Base size 16px.** Smaller body text is a constraint violation, not a style.
- **Modular scale**, ratio in the charter, default 1.2 for dense product UI and
  1.25 for marketing-leaning systems. Steps are generated; arbitrary sizes are
  rejected by the token-escape check.
- **Measure capped at 60–75ch.** Enforced on any emitted prose container.
- **Line height is role-dependent and that is not optional**: ~1.5 for body,
  ~1.15 for headings, 1.0 for single-line controls. One global line-height is
  the most common reason generated UI looks subtly wrong.
- **Hierarchy must come from more than size.** The charter carries three weights
  so the critic can check that a heading and its body differ on at least two
  axes of size, weight and colour.

On font choice the charter's `intent.avoid` is pre-seeded with the defaults
everything-looks-the-same is made of. The system does not forbid them — a team
with Inter in its brand guideline should use Inter — but the agent will not
*reach* for them.

## Changing the charter after components exist

Edits are a first-class flow, not a migration script.

1. The user edits intent or constraints in the studio.
2. The compiler produces the new token set and **diffs it against the old**.
3. Every existing component is re-checked against the new constraints without
   being regenerated. The result is a report:
   - *Unaffected* — the component's CSS references tokens whose values changed;
     it already follows. No action.
   - *Advisory* — now violates a preference. Listed, not blocked.
   - *Breaking* — now violates a constraint, typically contrast. Must be fixed.
4. The user chooses which components to re-run. Re-running is a component pass
   seeded with the existing primitive, so behaviour is preserved and only
   styling is reconsidered.

Most charter edits land in *unaffected*, because the components reference tokens
rather than values. That is the entire payoff of the three-tier model, and it is
the reason tokens are compiled rather than written.
