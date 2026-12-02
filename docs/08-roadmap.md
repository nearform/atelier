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

## M1 — Charter and tokens (2 weeks)

- [ ] `packages/charter`: Zod schema, OKLCH palette generation, three-tier token
      compiler, contrast verification.
- [ ] `packages/critic`: the source checks — token escape, tier, chain, scale.
- [ ] CLI: `atelier charter init` from a short brief, emitting `tokens.css`.
- [ ] A specimen page rendered from a charter.

**Exit criterion:** a charter in, a correct, verified, dark-mode-complete token
set out, with a specimen you can look at.

## M2 — One component, end to end, headless (2 weeks)

- [ ] `apps/engine`: `selectorAgent` (shipped vs bespoke), `behaviourAgent`,
      `primitiveAgent`, `stylistAgent`, tools.
- [ ] Both generation paths: configure a shipped primitive, and compose a
      bespoke one. The shipped path first — it covers most components.
- [ ] `componentPass` without the human step — generate, check, write.
- [ ] `packages/forge-kit`: primitive template, React emitter, package scaffold.
- [ ] `packages/critic`: rendered checks via Playwright + axe.

**Exit criterion:** `atelier component "Button: primary, secondary, ghost"`
produces a component that typechecks, passes every tier-1 check, and renders.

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
