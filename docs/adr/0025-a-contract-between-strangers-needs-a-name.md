# ADR-0025 — A contract between packages that never meet needs a name and a test

**Status:** Accepted · 2026-12-03 · supplements
[ADR-0006](0006-tokens-as-compiled-artifact.md) and
[ADR-0007](0007-sandboxed-preview.md)

## Context

Building the library inspector put a light/dark control next to the preview
for the first time. It did nothing. The surface stayed dark, the switch stayed
dark, and the button marked "light" sat there highlighted.

The cause: the charter emits dark rules keyed on `data-scheme`, and the
preview sandbox wrote `data-theme` onto `<html>`. The two attributes had never
agreed — not in M1, when both were written, nor in any milestone since.

Every consequence of that was invisible:

- `@atelier/charter` is internally consistent. Its tests assert the emitted
  CSS, and they pass.
- `@atelier/preview` is internally consistent. Its document sets an attribute
  and its CSS keys `color-scheme` on the same one, and that works.
- The rendered check *does* exercise both schemes — through Playwright's
  `colorScheme` emulation, which drives the **media query**. The media query
  arm was correct, so contrast and target size were measured correctly in both
  schemes and nothing failed.
- The two packages do not import one another, and until this milestone nothing
  imported both and compared them.

So for five milestones every preview rendered in whatever scheme the viewer's
operating system was set to, and the one control that was supposed to override
that moved `color-scheme` — native widgets — and not one design token.

## Decision

The attribute is named once, in `@atelier/contracts`, as `SCHEME_ATTRIBUTE`,
with the history above written next to it. Both packages import it.

That alone is not the fix. A shared constant stops the *next* drift; it does
not prove the two sides agree today, and it is trivially defeated by someone
writing the literal back in. So the check lives in `@atelier/pipeline` — the
one package that already depends on both — and it works by **reading the two
outputs**:

```
schemeAttributes(emittedCss) === schemeAttributes(sandboxDocument + bootstrap + sandboxCss)
```

It deliberately does not compare either side to `SCHEME_ATTRIBUTE`. Asserting
that both equal the constant would pass again the moment a literal reappears,
which is the failure it exists to catch. It also asserts the document pins
`light` explicitly and that the media-query arm carries its `:not()` guard,
because without the guard the OS preference wins over a stated choice — which
is a different way to produce the same symptom.

The test was run against the old code before being kept: two of its three
assertions fail there.

## Alternatives considered

**Put the constant in `@atelier/charter` and have preview import it.** The
charter does define the contract, so this reads well. It makes preview depend
on charter for one string, and it still needs the agreement test, because the
direction of the dependency is not the thing that was wrong.

**Assert the constant in both packages' own tests.** Cheap, and it is the
check that cannot work: each package would assert against the same constant it
already imports, and the test would be a tautology in both.

**Screenshot the preview in both schemes and compare.** Would have caught it,
and it is the heavyweight answer already rejected in
[ADR-0023](0023-decorative-markup-needs-its-own-instrument.md). Still the only
instrument that would catch a *wrong value* rather than a wrong name.

## Consequences

**Good.** The studio's scheme control now moves design tokens, which is what
makes the canvas worth looking at: a dark-mode bug in a generated component is
now visible in one click rather than by changing an OS setting.

**Good.** The pattern generalises. Any value that crosses a package boundary
without an import is a contract between strangers: name it in `contracts`, and
test the agreement from a package that can see both ends.

**Bad.** Nothing enumerates these contracts. This one was found because a
feature made it visible, not because anything looked for it. The honest
expectation is that there are others — the same shape as ADR-0023's blind
spot, and found the same way.

**Noted.** The emulation arm being correct is why this survived so long. A
check that exercises a feature through one of its two entry points reports
green for the whole feature, and says nothing about the other one.
