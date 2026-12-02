# Reference — the token tier contract

Three tiers. The contract between them is checked, not trusted.

```
TIER 1  primitive   raw generated scales
        --at-neutral-1…12   --at-brand-1…12   --at-size-0…24
        --at-text--1…5      --at-radius-1…4   --at-duration-1…4
        ✗ components must NEVER reference these
                    │
                    │  mapped by role, once per colour scheme
                    ▼
TIER 2  semantic    meaning, not value
        --at-surface  --at-surface-raised  --at-surface-sunken
        --at-text     --at-text-muted      --at-text-on-accent
        --at-border   --at-border-strong   --at-focus-ring
        --at-radius-control  --at-gap-tight  --at-duration-fast
        ✓ components may reference these
                    │
                    │  generated per component
                    ▼
TIER 3  component   the override seam
        --at-button-bg     --at-button-fg
        --at-button-radius --at-button-padding-x
        ✓ component CSS references ONLY these
```

## The three checks

| Check | Rule | Severity |
| --- | --- | --- |
| `token-escape` | No literal colour, size, radius or duration in component CSS. Border widths are the only exception | P0 |
| `token-tier` | A component may not reference a tier-1 token | P0 |
| `token-chain` | Every tier-3 token resolves through tier 2 to tier 1 | P0 |

A broken chain is a build failure, not a transparent background discovered in
production.

## Naming

`--at-<scope>-<role>-<variant?>`

- Tier 1: scope is the scale. `--at-neutral-7`, `--at-size-4`
- Tier 2: scope is the role. `--at-text-muted`, `--at-border-strong`
- Tier 3: scope is the component. `--at-button-bg-hover`

Roles, not appearances. `--at-text-muted`, never `--at-text-grey` — the whole
point is that it is not grey in every scheme.

## Why schemes are free

Tier 2 is defined once per scheme. Tier 3 and all component CSS point at tier 2
and never mention a scheme, so adding one is a tier-2 mapping and nothing else.

```css
:root                     { --at-surface: var(--at-neutral-1);  --at-text: var(--at-neutral-12); }
:root[data-scheme="dark"] { --at-surface: var(--at-neutral-12); --at-text: var(--at-neutral-1);  }
@media (prefers-color-scheme: dark) {
  :root:not([data-scheme="light"]) {
    --at-surface: var(--at-neutral-12); --at-text: var(--at-neutral-1);
  }
}
```

Note the `:not([data-scheme="light"])` guard: without it, a user who explicitly
chose light mode gets dark anyway at the OS level.

## How a consumer themes a component

By overriding tier 3. No CSS surgery, no `!important`, no internal class names.

```css
.marketing-cta {
  --at-button-bg: var(--at-positive-9);
  --at-button-radius: var(--at-radius-full);
}
```

This is the documented seam and the only supported one. If a component cannot be
themed this way, it is missing a tier-3 token, and the fix is to add one — not
to reach inside.
