import { readCost } from '@/lib/system'

/**
 * What this library has cost to judge.
 *
 * Deliberately not a dashboard. A dashboard shows a number going up; this
 * shows a number *and the reasons it might be wrong* — calls with no rate
 * card, token splits that did not add up, and the four things the rate table
 * does not model. A cost figure presented without those invites a comparison
 * against an invoice that it cannot win, and then nobody trusts any of it.
 */
export const dynamic = 'force-dynamic'

const usd = (n: number) => (n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`)
const tok = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n))

export default async function CostPage() {
  const report = await readCost()

  if (!report) {
    return (
      <main className="workbench">
        <h1>Cost</h1>
        <p className="notice">
          The engine did not answer. Start it, or check that it is the version with the ledger
          in it.
        </p>
      </main>
    )
  }

  const { summary, totals, runs, recent, unmodelled, ratesCheckedOn } = report

  if (!totals.length) {
    return (
      <main className="workbench">
        <h1>Cost</h1>
        <p className="notice">
          Nothing has been judged yet, so there is nothing to account for. The ledger fills on
          the first pass that reaches tier&nbsp;2 — which needs an <code>ANTHROPIC_API_KEY</code>.
        </p>
      </main>
    )
  }

  // Every figure below comes from the engine's own summary, so this page and
  // `pnpm cost` cannot tell a reader two different stories about one ledger.
  const { calls, failed, unpriced, unreconciled, costUsd: spent, split } = summary
  const cached = summary.cachedInputTokens
  const written = summary.cacheWriteTokens
  const input = summary.inputTokens
  const output = summary.outputTokens

  return (
    <main className="workbench">
      <h1>Cost</h1>
      <p className="small faint">
        Every call to a model, as it was billed at the rates in <code>pricing.ts</code>, checked
        against the published rates on {ratesCheckedOn}. The rates used are written onto each
        row, so editing that file changes what the next call costs and never what a past one did.
      </p>

      <section className="panel">
        <div className="chips">
          <span className="chip">
            <b>{unpriced ? `${usd(spent)}+` : usd(spent)}</b> {unpriced ? 'at least' : 'recorded'}
          </span>
          <span className="chip">
            <b>{calls}</b> call{calls === 1 ? '' : 's'}
          </span>
          <span className="chip">
            <b>{usd(spent / Math.max(1, calls))}</b> each
          </span>
          {failed > 0 && (
            <span className="chip" data-tone="warn">
              <b>{failed}</b> failed
            </span>
          )}
        </div>

        {unpriced > 0 && (
          <p className="notice" data-tone="warn">
            {unpriced} call{unpriced === 1 ? '' : 's'} ran on a model with no rate card, so their
            tokens are known and their cost is not. The figure above is a floor.
          </p>
        )}
        {unreconciled > 0 && (
          <p className="notice" data-tone="warn">
            {unreconciled} call{unreconciled === 1 ? '' : 's'} reported a token breakdown that did
            not sum to its own total. Their split between full-rate and cached tokens was inferred,
            so their cost is an estimate.
          </p>
        )}
      </section>

      <section className="panel" data-wide>
        <h2>By step</h2>
        <table>
          <thead>
            <tr>
              <th>Workflow</th>
              <th>Step</th>
              <th>Model</th>
              <th>Calls</th>
              <th>In</th>
              <th>Cached</th>
              <th>Wrote</th>
              <th>Out</th>
              <th>Cost</th>
            </tr>
          </thead>
          <tbody>
            {totals.map((row) => (
              <tr key={`${row.workflow}-${row.step}-${row.model}`}>
                <td>{row.workflow ?? '—'}</td>
                <td>{row.step}</td>
                <td className="small faint">{row.model}</td>
                <td>{row.calls}</td>
                <td>{tok(row.inputTokens)}</td>
                <td>{tok(row.cachedInputTokens)}</td>
                <td>{tok(row.cacheWriteTokens)}</td>
                <td>{tok(row.outputTokens)}</td>
                <td>
                  <b>{usd(row.costUsd)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel">
        <h2>Where it goes</h2>
        {split ? (
          <>
            <div className="chips">
              <span className="chip">
                input <b>{usd(split.inputUsd)}</b>{' '}
                {((split.inputUsd / (split.inputUsd + split.outputUsd)) * 100).toFixed(0)}%
              </span>
              <span className="chip">
                output <b>{usd(split.outputUsd)}</b>{' '}
                {((split.outputUsd / (split.inputUsd + split.outputUsd)) * 100).toFixed(0)}%
              </span>
            </div>
            <p className="small">
              {tok(input)} input tokens and {tok(output)} output tokens. Output bills at{' '}
              {split.outputMultiple.toFixed(0)}&times; the input rate and thinking counts as
              output, so <b>how much the judge reasons costs more than how much it is shown</b>.
              That inverts the premise the screenshot sampler was built on.
            </p>
          </>
        ) : (
          <p className="small faint">
            These rows span more than one rate card, so a single input/output split would be
            true of nothing. Filter to one model to see it.
          </p>
        )}
      </section>

      <section className="panel">
        <h2>Cache</h2>
        {cached === 0 && written === 0 ? (
          <p className="notice" data-tone="warn">
            Nothing was cached across {calls} call{calls === 1 ? '' : 's'}. The rubric is
            byte-identical on every call, so either nothing marks it cacheable or something
            before it varies — a timestamp or a run id in the prefix invalidates silently and
            raises nothing.
          </p>
        ) : (
          split && (
            <>
              <div className="chips">
                <span className="chip">
                  <b>{tok(cached)}</b> read
                </span>
                <span className="chip">
                  <b>{tok(written)}</b> written
                </span>
                <span className="chip">
                  net <b>{usd(split.cacheSavedUsd - split.cacheWriteOverheadUsd)}</b> saved
                </span>
              </div>
              <p className="small">
                Reads bill at a twentieth of the full input rate and saved{' '}
                {usd(split.cacheSavedUsd)}; writing those entries cost{' '}
                {usd(split.cacheWriteOverheadUsd)} extra, because a cache write bills at 1.25
                &times;. The first call in a burst is therefore dearer than it was, and every
                call after it is cheaper.
              </p>
              <p className="small faint">
                Caching every remaining input token would save a further{' '}
                {(split.remainingCacheHeadroomShare * 100).toFixed(1)}% of this bill. That is the
                ceiling on this lever — the rest is output.
              </p>
            </>
          )
        )}
      </section>

      <section className="panel" data-wide>
        <h2>By run</h2>
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Workflow</th>
              <th>Run</th>
              <th>Calls</th>
              <th>Cost</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((row, index) => (
              <tr key={`${row.runId}-${index}`}>
                <td className="small">{row.at.slice(0, 19).replace('T', ' ')}</td>
                <td>{row.workflow ?? '—'}</td>
                <td className="small faint">{row.runId ? row.runId.slice(0, 12) : '—'}</td>
                <td>{row.calls}</td>
                <td>
                  {usd(row.costUsd)}
                  {row.unpriced > 0 && <span className="small faint"> +{row.unpriced} unpriced</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel" data-wide>
        <h2>Recent calls</h2>
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Step</th>
              <th>Subject</th>
              <th>Took</th>
              <th>In</th>
              <th>Out</th>
              <th>Cost</th>
            </tr>
          </thead>
          <tbody>
            {recent.map((row, index) => (
              <tr key={`${row.at}-${index}`} data-dim={row.ok ? undefined : 'true'}>
                <td className="small">{row.at.slice(11, 19)}</td>
                <td>{row.step}</td>
                <td>{row.subject ?? '—'}</td>
                <td>{(row.ms / 1000).toFixed(1)}s</td>
                <td>{tok(row.inputTokens)}</td>
                <td>{tok(row.outputTokens)}</td>
                <td>
                  {row.costUsd === null ? (
                    <span className="small faint">unpriced</span>
                  ) : (
                    usd(row.costUsd)
                  )}
                  {!row.ok && <span className="small faint"> failed</span>}
                  {row.inputTokens > 0 && !row.reconciled && (
                    <span className="small faint"> estimated</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel">
        <h2>Not modelled</h2>
        <p className="small faint">
          Four things that would make a real invoice higher than the figures above. None of them
          applies to how the judge is called today; they are here so a reader comparing this to a
          bill knows what was left out.
        </p>
        <ul className="small">
          {unmodelled.map((caveat) => (
            <li key={caveat}>{caveat}</li>
          ))}
        </ul>
      </section>
    </main>
  )
}
