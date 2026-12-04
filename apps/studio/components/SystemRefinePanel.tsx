'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Axis, SystemRefineResult, SystemRefinePlan } from '@/lib/system'

const AXES: Axis[] = ['radius', 'padding', 'weight', 'duration']

/**
 * One decision, applied to every component.
 *
 * The per-component Refine tab is for a component that is wrong on its own.
 * This is for the far more common case: the *system* should be tighter, and
 * doing that eight times by hand is how a library ends up with seven
 * components that agree and one that does not.
 *
 * It writes all or nothing, and says so before you press anything.
 */
export function SystemRefinePanel({
  charter,
}: {
  charter: { verdict: 'matches' | 'ahead' | 'foreign'; matches: boolean; reason?: string } | null
}) {
  const router = useRouter()
  const [notes, setNotes] = useState('')
  const [from, setFrom] = useState<string | undefined>(undefined)
  const [plan, setPlan] = useState<SystemRefinePlan | null>(null)
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<SystemRefineResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  const latest = useRef(0)

  useEffect(() => {
    const ticket = ++latest.current
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/system/refine', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ notes, fromDirectionId: from }),
        })
        const body = (await response.json()) as { plan?: SystemRefinePlan; error?: string }
        if (ticket !== latest.current) return
        if (body.plan) {
          setPlan(body.plan)
          setError(null)
        } else {
          setError(body.error ?? 'The engine could not plan that.')
        }
      } catch {
        if (ticket === latest.current) setError('The engine is not answering.')
      }
    }, 180)
    return () => clearTimeout(timer)
  }, [notes, from])

  const apply = async () => {
    setRunning(true)
    setResult(null)
    try {
      const response = await fetch('/api/system/refine', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ notes, fromDirectionId: from, apply: true }),
      })
      const body = (await response.json()) as SystemRefineResult
      setResult(body)
      if (body.run?.ok) {
        setNotes('')
        setFrom(undefined)
        router.refresh()
      }
    } catch {
      setError('The engine is not answering.')
    } finally {
      setRunning(false)
    }
  }

  if (!plan) {
    return <div className="empty">{error ?? 'Reading the library…'}</div>
  }

  const words = Object.keys(plan.vocabulary).sort()
  const usable = charter !== null && charter.verdict !== 'foreign'
  const canApply = plan.moving.length > 0 && usable && !running

  return (
    <div className="workbench">
      <section className="panel">
        <h3>Start from</h3>
        <p className="small muted">
          A shared starting point is what makes this one decision rather than
          eight. Without one, each component is nudged from wherever it already
          sits — and components with no recorded position cannot move at all.
        </p>
        <div className="choices">
          <button
            type="button"
            className="choice"
            data-active={from === undefined}
            onClick={() => setFrom(undefined)}
          >
            <strong>Where each one is</strong>
            <span className="small muted">
              Nudge each component from its own recorded position.
            </span>
          </button>
          {plan.catalogue.map((direction) => (
            <button
              key={direction.id}
              type="button"
              className="choice"
              data-active={from === direction.id}
              onClick={() => setFrom(direction.id)}
            >
              <strong>{direction.label}</strong>
              <span className="small muted">{direction.rationale}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="panel">
        <h3>What to change</h3>
        <label className="field">
          <span>Notes</span>
          <textarea
            rows={2}
            value={notes}
            placeholder="tighter, snappier"
            onChange={(event) => setNotes(event.target.value)}
          />
        </label>
        <p className="small muted" style={{ margin: '2px 0 8px' }}>
          The same vocabulary as a single component. Click a word to add it.
        </p>
        <div className="chips">
          {words.map((word) => (
            <button
              key={word}
              type="button"
              className="chip"
              onClick={() => setNotes((c) => (c ? `${c.trim()}, ${word}` : word))}
            >
              {word}
            </button>
          ))}
        </div>
      </section>

      <section className="panel">
        <h3>What would happen</h3>
        <div className="row" style={{ marginBottom: 10 }}>
          <span className="badge" data-tone="accent">{plan.moving.length} moving</span>
          {plan.settled.length ? (
            <span className="badge">{plan.settled.length} already there</span>
          ) : null}
          {plan.blocked.length ? (
            <span className="badge" data-tone="warn">
              {plan.blocked.length} with no position
            </span>
          ) : null}
        </div>

        {plan.blocked.length ? (
          <p className="small muted">
            {plan.blocked.join(', ')} {plan.blocked.length === 1 ? 'has' : 'have'} no recorded
            ladder position, so {plan.blocked.length === 1 ? 'it' : 'they'} cannot be nudged.
            Pick a starting direction above and {plan.blocked.length === 1 ? 'it' : 'they'} will
            move with the rest.
          </p>
        ) : null}

        {charter === null || charter.verdict === 'foreign' ? (
          <div className="notice" data-tone="warn" style={{ marginTop: 10 }}>
            <p className="small" style={{ margin: 0 }}>
              {charter?.reason ?? 'No charter was found for this system.'} Regenerating is
              refused.
            </p>
          </div>
        ) : null}

        <button
          type="button"
          className="primary"
          style={{ marginTop: 12 }}
          disabled={!canApply}
          onClick={apply}
        >
          {running
            ? `Regenerating ${plan.moving.length} components…`
            : `Apply to ${plan.moving.length} component${plan.moving.length === 1 ? '' : 's'}`}
        </button>
        <p className="small muted" style={{ marginTop: 8 }}>
          <strong>All or nothing.</strong> Every component is re-planned and put through
          every gate before any of them is written. If one fails, none is written and
          the package is exactly as it was.
        </p>

        {result ? <Outcome result={result} /> : null}
        {error ? (
          <p className="small" style={{ color: 'var(--warn)' }}>
            {error}
          </p>
        ) : null}
      </section>

      <section className="panel" style={{ gridColumn: '1 / -1' }}>
        <h3>Component by component</h3>
        <table>
          <thead>
            <tr>
              <th>Component</th>
              <th>From</th>
              <th>To</th>
              <th>What changes</th>
            </tr>
          </thead>
          <tbody>
            {plan.entries.map(({ name, displayName, plan: entry }) => {
              const moved = Boolean(entry.to && entry.moved)
              const changes = moved
                ? AXES.filter((axis) => entry.to!.rungs[axis] !== entry.from!.rungs[axis]).map(
                    (axis) =>
                      `${axis} ${entry.from!.rungs[axis]} → ${entry.to!.rungs[axis]}`,
                  )
                : []
              return (
                <tr key={name} data-dim={!moved}>
                  <td>{displayName}</td>
                  <td className="muted">{entry.from ? entry.from.label : '—'}</td>
                  <td>{moved ? entry.to!.label : <span className="muted">unchanged</span>}</td>
                  <td className="small">
                    {changes.length ? (
                      changes.join(', ')
                    ) : (
                      <span className="muted">
                        {entry.from ? 'already there' : 'no ladder position'}
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>
    </div>
  )
}

function Outcome({ result }: { result: SystemRefineResult }) {
  if (result.refused) {
    return (
      <div className="notice" data-tone="warn" style={{ marginTop: 12 }}>
        <p className="small" style={{ margin: 0 }}>
          {result.refused}
        </p>
      </div>
    )
  }
  if (!result.run) return null

  if (result.run.ok) {
    return (
      <>
        <div className="notice" data-tone="ok" style={{ marginTop: 12 }}>
          <p className="small" style={{ margin: 0 }}>
            {result.run.components.length} components regenerated and written —{' '}
            {result.run.written.length} files, in one commit.
          </p>
        </div>
        <Scores judged={result.judged} />
      </>
    )
  }

  const failed = result.run.components.filter((component) => !component.ok)
  return (
    <div className="notice" data-tone="warn" style={{ marginTop: 12 }}>
      <p className="small" style={{ margin: '0 0 6px' }}>
        {result.run.abandoned}
      </p>
      <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
        {failed.map((component) => (
          <li key={component.name}>
            <strong>{component.name}</strong> —{' '}
            {component.findings[0]?.message ?? 'did not clear the gate'}
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * What the change did to each component, one row each.
 *
 * Not an average. "Tighter" can lift six components and cost the seventh four
 * points, and the mean of those is precisely the number that hides it — the
 * one component that got worse is the reason anyone is looking.
 */
function Scores({ judged }: { judged?: SystemRefineResult['judged'] }) {
  if (!judged?.length) return null

  const compared = judged.filter((entry) => entry.movement)
  if (!compared.length) {
    const reason = judged[0]
    return (
      <p className="small muted" style={{ marginTop: 10 }}>
        No component had a recorded score to compare against, so there is no before and
        after this time. {reason?.after?.source === 'judge'
          ? 'Each one is scored now, so the next change to the system will have one.'
          : reason?.note}
      </p>
    )
  }

  return (
    <div style={{ marginTop: 10 }}>
      <table>
        <thead>
          <tr>
            <th>Component</th>
            <th>Before</th>
            <th>After</th>
            <th>Change</th>
          </tr>
        </thead>
        <tbody>
          {compared.map((entry) => (
            <tr key={entry.name}>
              <td>{entry.displayName}</td>
              <td>{entry.movement!.before}</td>
              <td>{entry.movement!.after}</td>
              <td
                style={{
                  color:
                    entry.movement!.direction === 'worse'
                      ? 'var(--warn)'
                      : entry.movement!.direction === 'better'
                        ? 'var(--ok)'
                        : undefined,
                }}
              >
                {entry.movement!.delta > 0 ? '+' : ''}
                {entry.movement!.delta}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {compared.length < judged.length ? (
        <p className="small muted" style={{ marginTop: 6 }}>
          {judged.length - compared.length} of {judged.length} had no earlier score to compare
          against and are not listed. They have one now.
        </p>
      ) : null}
    </div>
  )
}
