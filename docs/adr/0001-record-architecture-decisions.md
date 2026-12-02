# ADR-0001 — Record architecture decisions

**Status:** Accepted · 2026-12-02

## Context

Atelier's shape is decided by a handful of early choices — two third-party
libraries, a token model, a sandbox boundary. Several of them are bets on
software that is explicitly beta. In six months someone will ask why the output
package has no dependency on Atelier, or why tokens are compiled rather than
written, and the answer needs to be recoverable without archaeology.

A codebase built largely with agents has a sharper version of this problem.
Agents read what is written down. A decision that lives only in someone's head
is a decision the next contributor — human or not — will quietly reverse.

## Decision

Keep ADRs in `docs/adr/`, numbered, immutable once accepted. Any change that
would need a paragraph of justification in a pull request gets a record instead.

Each record states context, decision, alternatives considered, and consequences
including the costs. Superseding a decision means a new record that says what it
supersedes, not an edit to the old one.

## Alternatives considered

**A wiki.** Drifts from the code, needs a second account, and is invisible to an
agent working in the repository.

**Long pull request descriptions.** The reasoning exists but is unfindable six
months later, and it is attached to a diff rather than to a decision.

**Nothing.** The default, and the reason most codebases cannot explain
themselves.

## Consequences

Decisions are reviewable as decisions. New contributors and agents can read the
reasoning rather than infer it. The cost is roughly twenty minutes per record,
paid at the moment of deciding, when the reasoning is still in working memory.
