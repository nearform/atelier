# Spikes

Throwaway code that answers a question. Kept because the answer is only
believable with the code beside it. Findings: [docs/09-m0-findings.md](../docs/09-m0-findings.md).

## `m0` — UI SDK substrate

```bash
pnpm --dir spikes/m0 install
pnpm --dir spikes/m0 exec tsc --noEmit
pnpm --dir spikes/m0 exec vite --port 5181
```

- `src/bespoke.ts` — a bespoke primitive composed from raw behaviours
  (`definePrimitive` + `createChange` + `createRovingFocus` + `selects`)
- `src/App.tsx` — it rendered through `@ui-sdk/react`, beside the **shipped**
  `@ui-sdk/core/combobox` for comparison. `/`
- `src/web-probe.ts` + `web.html` — the *same* primitive as custom elements via
  `@ui-sdk/web`. `/web.html`

Two bugs live in the git history of `src/bespoke.ts`, both deliberate to keep:
selecting a disabled item on arrow-key move, and option-derived state not
re-derived in `sync`. The second typechecked and passed in React; only the web
components adapter exposed it.

## `m0-mastra` — durable suspend and resume

```bash
pnpm --dir spikes/m0-mastra install
RUNID=$(pnpm --dir spikes/m0-mastra exec tsx src/start.ts | awk '/^runId/{print $3}')
pnpm --dir spikes/m0-mastra exec tsx src/resume.ts "$RUNID"
```

Two processes. The first suspends at a decision point and exits; the second
starts cold, recovers the run from LibSQL by id, and resumes it to success. No
model calls — workflow mechanics only.
