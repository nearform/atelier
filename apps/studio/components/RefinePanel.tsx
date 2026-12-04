'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Axis, RefinePlan, RefineResult } from '@/lib/system'
import { Movement } from './Movement'

const AXES: Axis[] = ['radius', 'padding', 'weight', 'duration']

/**
 * The workbench half of a component page.
 *
 * Two rules shape it. Planning is free and happens as you type, so the panel
 * can say what a note means *before* anything runs. Applying is a separate,
 * deliberate press that re-runs the whole pass — nothing is patched — and it
 * is disabled whenever the plan says nothing would change.
 */
export function RefinePanel({
  name,
  charter,
}: {
  name: string
  /** Null when no charter was found at all; otherwise how it stands. */
  charter: { verdict: 'matches' | 'ahead' | 'foreign'; matches: boolean; reason?: string } | null
}) {
  const router = useRouter()
  const [notes, setNotes] = useState('')
  const [from, setFrom] = useState<string | undefined>(undefined)
  const [rungs, setRungs] = useState<Partial<Record<Axis, number>> | undefined>(undefined)
  const [plan, setPlan] = useState<RefinePlan | null>(null)
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<RefineResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  // One in-flight plan at a time, and a late reply never overwrites a newer
  // one — the classic way a notes box ends up showing the previous answer.
  const latest = useRef(0)

  useEffect(() => {
    const ticket = ++latest.current
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/system/${name}/refine`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ notes, fromDirectionId: from, rungs }),
        })
        const body = (await response.json()) as { plan?: RefinePlan; error?: string }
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
  }, [name, notes, from, rungs])

  const apply = async () => {
    setRunning(true)
    setResult(null)
    try {
      const response = await fetch(`/api/system/${name}/refine`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ notes, fromDirectionId: from, rungs, apply: true }),
      })
      const body = (await response.json()) as RefineResult & { error?: string }
      setResult(body)
      if (body.run?.ok) {
        setNotes('')
        setRungs(undefined)
        setFrom(undefined)
        router.refresh()
      }
    } catch {
      setError('The engine is not answering.')
    } finally {
      setRunning(false)
    }
  }

  const words = useMemo(
    () => (plan ? Object.keys(plan.vocabulary).sort() : []),
    [plan],
  )
  const understood = new Set(plan?.understood.map((n) => n.word) ?? [])
  const usable = charter !== null && charter.verdict !== 'foreign'
  const canApply = Boolean(plan?.to && plan.moved && usable && !running)

  if (!plan) {
    return <div className="empty">{error ?? 'Reading this component’s direction…'}</div>
  }

  // A plan whose rungs are not numbers cannot be drawn, and drawing one anyway
  // is what took this page down once. The engine validates what it reads from
  // disk; this is the second half of the same guard.
  const usableRungs = (rungs?: Record<Axis, number>) =>
    Boolean(rungs) && AXES.every((axis) => Number.isFinite(rungs![axis]))
  if (plan.from && !usableRungs(plan.from.rungs)) {
    return (
      <div className="notice" data-tone="warn">
        <p className="small" style={{ margin: 0 }}>
          This component records a direction the engine could not read a ladder
          position from, so there is nothing to refine against. Regenerating it
          from a catalogue direction records the position as well as the name.
        </p>
      </div>
    )
  }

  return (
    <div className="workbench">
      <section className="panel">
        <h3>Where it is now</h3>
        {plan.from ? (
          <>
            <p className="small muted">{plan.note}</p>
            <Ladders
              rungs={plan.from.rungs}
              to={plan.to?.rungs}
              ladders={plan.ladders}
              onChange={(axis, value) =>
                setRungs({ ...(rungs ?? plan.to?.rungs ?? plan.from!.rungs), [axis]: value })
              }
            />
            <p className="small muted" style={{ marginTop: 10 }}>
              {plan.from.rationale}
            </p>
          </>
        ) : (
          <>
            <p className="small muted">{plan.note}</p>
            <div className="choices">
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
          </>
        )}
      </section>

      <section className="panel">
        <h3>What to change</h3>
        <label className="field">
          <span>Notes</span>
          <textarea
            rows={2}
            value={notes}
            placeholder="rounder, a little tighter"
            onChange={(event) => {
              setNotes(event.target.value)
              setRungs(undefined)
            }}
          />
        </label>

        <p className="small muted" style={{ margin: '2px 0 8px' }}>
          This planner reads a vocabulary, not free text. Click a word to add it.
        </p>
        <div className="chips">
          {words.map((word) => (
            <button
              key={word}
              type="button"
              className="chip"
              data-active={understood.has(word)}
              onClick={() => {
                setNotes((current) => (current ? `${current.trim()}, ${word}` : word))
                setRungs(undefined)
              }}
            >
              {word}
            </button>
          ))}
        </div>

        {plan.unrecognised.length ? (
          <p className="small muted" style={{ marginTop: 10 }}>
            Ignored: {plan.unrecognised.join(', ')}.
          </p>
        ) : null}

        {plan.clamped.length ? (
          <div className="notice" data-tone="warn" style={{ marginTop: 10 }}>
            <p className="small" style={{ margin: 0 }}>
              Already at the end of the ladder:{' '}
              {plan.clamped.map((c) => `${c.axis} ${c.delta > 0 ? 'up' : 'down'}`).join(', ')}.
              Changing the charter is what moves these further.
            </p>
          </div>
        ) : null}
      </section>

      <section className="panel">
        <h3>What would happen</h3>
        {plan.to && plan.moved ? (
          <>
            <p className="small">{plan.to.rationale}</p>
            <table style={{ marginTop: 10 }}>
              <thead>
                <tr>
                  <th>Axis</th>
                  <th>From</th>
                  <th>To</th>
                </tr>
              </thead>
              <tbody>
                {AXES.filter((axis) => plan.to!.rungs[axis] !== plan.from?.rungs[axis]).map(
                  (axis) => (
                    <tr key={axis}>
                      <td>{axis}</td>
                      <td className="muted">{plan.from?.rungs[axis] ?? '—'}</td>
                      <td>
                        <strong>{plan.to!.rungs[axis]}</strong>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </>
        ) : (
          <p className="small muted">
            Nothing would change yet. {plan.from ? 'Add a note or move a slider.' : ''}
          </p>
        )}

        {charter === null || charter.verdict === 'foreign' ? (
          <div className="notice" data-tone="warn" style={{ marginTop: 10 }}>
            <p className="small" style={{ margin: 0 }}>
              {charter
                ? `${charter.reason} Regenerating is refused until the charter and the package agree.`
                : 'No charter was found for this system, so nothing can be regenerated. The Charter page says where it looked.'}
            </p>
          </div>
        ) : charter.verdict === 'ahead' ? (
          <div className="notice" data-tone="accent" style={{ marginTop: 10 }}>
            <p className="small" style={{ margin: 0 }}>
              The charter has been edited since this package was generated. Applying
              brings this component — and the shared tokens — up to date; the others
              stay on the older rules until you refine them too.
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
          {running ? 'Regenerating…' : 'Apply and regenerate'}
        </button>
        <p className="small muted" style={{ marginTop: 8 }}>
          Re-plans this component from the charter and the new direction and puts it
          through every gate — typecheck, the deterministic checks, the behavioural
          contract and a real browser. Nothing is patched.
        </p>

        {result ? <Outcome result={result} /> : null}
        {error ? (
          <p className="small" style={{ color: 'var(--warn)' }}>
            {error}
          </p>
        ) : null}
      </section>
    </div>
  )
}

function Outcome({ result }: { result: RefineResult }) {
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

  const blocking = result.run.findings.filter((f) => f.severity <= 1)
  return (
    <>
    <div className="notice" data-tone={result.run.ok ? 'ok' : 'warn'} style={{ marginTop: 12 }}>
      {result.run.ok ? (
        <p className="small" style={{ margin: 0 }}>
          Regenerated and written — {result.run.written.length} files. The canvas and
          code tabs now show the new version.
        </p>
      ) : (
        <>
          <p className="small" style={{ margin: '0 0 6px' }}>
            Refused by the gate, so nothing was written. The component on disk is
            untouched.
          </p>
          <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
            {blocking.map((finding, index) => (
              <li key={index}>
                <strong>{finding.rule}</strong> — {finding.message}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
    {result.run.ok ? <Movement judged={result.run.judged} /> : null}
    </>
  )
}

function Ladders({
  rungs,
  to,
  ladders,
  onChange,
}: {
  rungs: Record<Axis, number>
  to?: Record<Axis, number>
  ladders: Record<Axis, number>
  onChange: (axis: Axis, value: number) => void
}) {
  return (
    <div className="ladders">
      {AXES.map((axis) => {
        const value = to?.[axis] ?? rungs[axis]
        return (
          <label key={axis} className="ladder">
            <span className="ladder-name">{axis}</span>
            <input
              type="range"
              min={0}
              max={ladders[axis] - 1}
              step={1}
              value={value}
              onChange={(event) => onChange(axis, Number(event.target.value))}
            />
            <span className="ladder-value" data-moved={value !== rungs[axis]}>
              {value}
              <span className="muted">/{ladders[axis] - 1}</span>
            </span>
          </label>
        )
      })}
    </div>
  )
}
