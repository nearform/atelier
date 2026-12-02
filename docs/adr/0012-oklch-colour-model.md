# ADR-0012 — Palettes are authored and stored in OKLCH

**Status:** Accepted · 2026-12-02

## Context

Atelier generates palettes rather than receiving them: the user gives a brand
colour and an intent, and the compiler produces twelve steps, in two or more
colour schemes, every text pair of which must meet a contrast constraint.

Generating scales in hex or HSL does not work well. Lightness in those spaces is
not perceptual, so evenly spaced steps look bunched in the midtones and washed
out at the ends, and the problem differs per hue — a yellow and a blue at the
same HSL lightness are nothing alike to the eye. The usual workaround is a human
hand-tuning every step, which is exactly the labour this product removes.

## Decision

Palettes are authored, computed and stored in **OKLCH**.

- The charter stores hue and chroma per accent, plus a neutral hue and chroma.
- The compiler generates the twelve steps by walking lightness on a tuned curve,
  with chroma adjusted per step so saturated hues do not go out of gamut at the
  extremes.
- Hex is accepted as **input** — brand guidelines exist — and converted on the
  way in. The charter stores OKLCH.
- Emitted CSS uses `oklch()` with a hex fallback generated at compile time.
- **Generated contrast is predictable, and verified anyway.** The compiler
  computes the real WCAG ratio for every emitted semantic pair and fails if a
  text pair misses the charter's constraint. Predictable is not correct.
- **`neutral.chroma` may not be `0`.** It defaults to `0.006` and the compiler
  refuses zero.

## Alternatives considered

**Hex scales, hand-tuned.** What most design systems do. Correct results,
produced by a person spending a day, per palette, per scheme. Incompatible with
generating a palette from a hue.

**HSL.** Easy to compute with, perceptually wrong, and the wrongness varies by
hue, which is the worst property for a generated scale.

**A pre-built palette library** (Radix Colors). Excellent, and it ships fixed
palettes — the user cannot bring their own brand hue, which is most of the
point. Its *step semantics* are a good model, though, and tier 2 borrows the
idea of mapping steps to roles.

**LCH / CIELAB.** Perceptual, but with known hue-shift artefacts in the blue
range that OKLCH was specifically designed to fix.

## Consequences

**Good.** A brand hue in, a coherent, contrast-correct, dark-mode-complete
palette out, with no hand-tuning. Steps are perceptually even. Changing a brand
colour is one charter field. Browser support for `oklch()` is broad in 2026 and
a hex fallback covers the rest.

**Bad.** OKLCH is unfamiliar. A user who knows their brand as `#5B5BD6` will not
recognise `oklch(55% 0.19 277)`, so the studio always shows hex alongside and
accepts hex input. Gamut mapping at high chroma needs care, and a
naively-generated step can be out of sRGB gamut — the compiler clamps and has
tests for it.

**On tinted neutrals.** Refusing a chroma of zero is an opinionated choice, not
a technical necessity. Pure grey beside a saturated brand colour reads as dirty;
a neutral carrying a trace of the brand hue reads as intentional. The rule comes
from [Impeccable](https://impeccable.style/) and we think it is right. It is a
default in the schema, so a user who disagrees can set `0.001` and move on.
