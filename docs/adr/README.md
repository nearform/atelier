# Architecture Decision Records

Each record states the context, the decision, the alternatives that were
genuinely considered, and the consequences — including the bad ones. A record
that lists no downside has not been thought about hard enough.

Format: a trimmed [MADR](https://adr.github.io/madr/). Records are immutable
once accepted; a changed mind produces a new record that supersedes the old one.

| # | Decision | Status |
| --- | --- | --- |
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions | Accepted |
| [0002](0002-ui-sdk-as-component-substrate.md) | UI SDK as the component substrate | Accepted |
| [0003](0003-mastra-for-orchestration.md) | Mastra for agent orchestration | Accepted |
| [0004](0004-react-first-export.md) | React-first multi-framework export, gated by capability probes | ~~Accepted~~ Superseded by 0014 |
| [0005](0005-human-in-the-loop-via-workflow-suspend.md) | Human-in-the-loop via durable workflow suspension | Accepted |
| [0006](0006-tokens-as-compiled-artifact.md) | Design tokens are compiled, never hand-written | Accepted |
| [0007](0007-sandboxed-preview.md) | Generated code renders in a separate-origin sandbox | Accepted |
| [0008](0008-two-tier-critique.md) | Two-tier critique: deterministic gate, then LLM judge | Accepted |
| [0009](0009-two-services-not-one.md) | Two services — studio and engine — not one Next.js app | Accepted |
| [0010](0010-output-is-a-publishable-package.md) | Output is a standalone publishable package with no Atelier dependency | Accepted |
| [0011](0011-bounded-refinement-loop.md) | The refinement loop is bounded and admits defeat | Accepted |
| [0012](0012-oklch-colour-model.md) | Palettes are authored and stored in OKLCH | Accepted |
| [0013](0013-prefer-shipped-primitives.md) | Prefer a shipped primitive; compose behaviours only when none fits | Accepted |
| [0014](0014-multi-framework-export-confirmed.md) | Multi-framework export confirmed; probes become correctness tests | Accepted |
| [0015](0015-directions-are-ladder-positions.md) | A design direction is a position on a ladder, not a set of values | Accepted |
| [0016](0016-the-judge-abstains.md) | With no judge configured, tier 2 abstains rather than scores | Accepted |
| [0017](0017-narrow-engine-api.md) | The studio talks to a narrow API, not a generic workflow server | Accepted |
| [0018](0018-looks-are-seeded-archetypes.md) | Three looks are seeded archetypes, varying five families at once | Accepted |
| [0019](0019-memory-is-a-file-of-decisions.md) | Memory is a readable file of decisions, and it moves the offer | Accepted |
| [0020](0020-charter-edits-have-three-verdicts.md) | A charter edit reports three verdicts, not a diff | Accepted |
| [0021](0021-the-judge-is-wired.md) | The judge is wired, and a model failure is never a score | Accepted |
| [0022](0022-parity-is-the-accessibility-tree.md) | Adapter parity is measured on the accessibility tree | Accepted |
| [0023](0023-decorative-markup-needs-its-own-instrument.md) | Decorative markup needs its own instrument | Accepted |
| [0024](0024-the-studio-is-a-library-browser.md) | The studio is a library browser, not a run console | Accepted |
| [0025](0025-a-contract-between-strangers-needs-a-name.md) | A contract between packages that never meet needs a name and a test | Accepted |
| [0026](0026-the-studio-writes.md) | The studio writes, and every write has a free rehearsal | Accepted |
| [0027](0027-a-package-carries-its-own-charter.md) | A package carries the charter that produced it, and says where it sits | Accepted |
| [0028](0028-atomicity-follows-the-decision.md) | Atomicity follows the unit of the decision | Accepted |
| [0029](0029-a-rate-is-recorded-with-the-call.md) | A rate is recorded with the call, not looked up later | Accepted |
| [0030](0030-a-score-travels-with-the-component.md) | A score travels with the component, so a refinement can be compared | Accepted |
| [0031](0031-the-sampler-covers-the-matrix.md) | The sampler covers the matrix rather than ranking it | Accepted |
| [0032](0032-a-press-has-to-show-something.md) | A press has to show something, and a check has to say so | Accepted |
| [0033](0033-the-proportion-is-the-component.md) | The proportion is the component | Accepted |
