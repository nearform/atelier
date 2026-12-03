# ADR-0024 — The studio is a library browser, not a run console

**Status:** Accepted · 2026-12-03 · supersedes the studio shape assumed by
[ADR-0009](0009-two-services-not-one.md) and [ADR-0017](0017-narrow-engine-api.md)

## Context

Through M1–M5 the studio was a console for *runs*. Its pages were
`/runs/:pass/:runId` and a form to start one. That followed the architecture
honestly: the engine's API is a run API, so the UI was a view onto runs.

It is the wrong primary object. A run is a thing that happened once; the
design system is the thing that persists, that a team opens on a Tuesday to
check how the switch looks when it is disabled, and that a new engineer reads
to learn what exists. After the fan-out and the system pass, Atelier had eight
components on disk and nowhere to look at them except the raw preview origin,
one `index.html` at a time, with no index and no way to see the source.

The reference point is Storybook, and the reason it earned its place is not
its sidebar: it is that a component library is only real when you can *see
every state of every component, next to the code that produces it*.

## Decision

The studio's home is the **library**. Navigation is permanent: a sidebar
listing every generated component, with the run console demoted to a page you
reach when you start one.

Each component has one page with three tabs:

- **Canvas** — the sandboxed preview, with a story picker and a light/dark
  control. The stories come *from the bundle*, over `postMessage`: the host
  cannot know them any other way, which is why nothing ever sent `set-story`
  before this milestone.
- **Code** — every emitted file, grouped by adapter (React, Vue, Solid,
  Svelte, Angular, styles, stories and tests, metadata), with line numbers and
  a copy button.
- **Tokens** — the tier-3 tokens this component declares.

This needs the engine to serve the **system on disk**, not just run records,
so it gains four read-only routes: `GET /system`, `GET /system/:name`,
`GET /system/:name/file?path=`, and `POST /system/:name/preview` to build a
sandbox for a component on demand. Every path is resolved inside the system
root and rejected if it escapes.

## Alternatives considered

**Use Storybook.** It is the obvious answer and it was weighed seriously. It
assumes one framework per instance, and the whole point of this output is that
it ships five. Atelier would have to generate five Storybook setups, or pick
one and let the other four be unviewable. The inspector here is maybe 400
lines and shows all five side by side.

**Generate a static site into the package.** Appealing — the library would
travel with the output and need no engine. It also freezes: the preview
sandbox exists for a reason (ADR-0007), and a static export either loses the
origin separation or ships a server anyway. Worth revisiting as an *export*,
not as the thing you use while designing.

**Keep the run console as home and add a library page.** This is what the
first sketch did. It puts the ephemeral thing in front of the durable one, and
every visit starts by asking "which run was that?".

## Consequences

**Good.** The output of a pass is now inspectable without knowing a run ID, a
file path, or which port serves previews. The code tab makes the five-adapter
claim legible rather than asserted — you can read the Svelte and the Angular
next to each other.

**Good.** The engine's API stays narrow in the sense ADR-0017 meant: four
nouns, read-only, no generic workflow surface. The studio still cannot drive
Mastra directly.

**Bad.** The studio now reads the filesystem through the engine for *every*
page, so it is useless when the engine is down. It says so rather than
rendering an empty library — but the coupling is real and it is new.

**Bad.** One system directory at a time, chosen by `ATELIER_SYSTEM_DIR`.
Comparing two fan-out options side by side still means two processes.

**Unresolved.** Nothing in the studio writes. Editing a component's charter
from its page is the obvious next thing and would make the inspector a
workbench rather than a window.
