'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { Decision } from '@atelier/contracts'
import type { Pass } from '@/lib/engine'
import {
  cardsFor, recommendationHeading, roundLabel, severityLabel, stallSummary, stepFor,
} from '@/lib/decision'
import { PreviewFrame } from './PreviewFrame'
import { Score } from './Score'

async function resume(
  pass: Pass,
  runId: string,
  step: string,
  resumeData: Record<string, unknown>,
) {
  const response = await fetch(`/api/runs/${pass}/${runId}/resume`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ step, resumeData }),
  })
  if (!response.ok) throw new Error((await response.json()).error ?? 'The engine refused that.')
}

export function DecisionView({
  pass,
  runId,
  decision,
}: {
  pass: Pass
  runId: string
  decision: Decision
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const [notes, setNotes] = useState('')

  const send = async (resumeData: Record<string, unknown>) => {
    setBusy(true)
    setFailed(null)
    try {
      await resume(pass, runId, stepFor(decision), resumeData)
      // The studio holds no workflow state of its own (ADR-0005). Reloading
      // is not a fallback here — it is the entire state management strategy.
      router.refresh()
    } catch (error) {
      setFailed((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (decision.kind === 'choose-look') {
    return (
      <>
        <h1>{decision.system}</h1>
        <p className="muted">
          Three looks. Whichever you take, every component after it is an
          expression of that choice — so look at the specimens rather than the
          descriptions.
        </p>

        {decision.families.length > 0 ? (
          <p className="small muted">
            They differ in {decision.families.join(', ')}.
          </p>
        ) : null}

        {decision.note ? (
          <div className="notice" data-tone="warn" style={{ marginBottom: 20 }}>
            <p className="small" style={{ margin: 0 }}>
              {decision.note}
            </p>
          </div>
        ) : null}

        <div className="cards">
          {decision.looks.map((look) => (
            <div
              className="card"
              key={look.id}
              data-recommended={look.id === decision.recommendation.directionId}
            >
              <div>
                <h3>{look.label}</h3>
                {look.id === decision.recommendation.directionId ? (
                  <span className="badge" data-tone="accent">
                    Listed first
                  </span>
                ) : null}
              </div>

              {look.specimenUrl ? (
                <iframe
                  className="frame"
                  style={{ height: 320 }}
                  src={look.specimenUrl}
                  title={`${look.label} specimen`}
                  sandbox="allow-scripts allow-same-origin"
                />
              ) : (
                <div className="frame" style={{ display: 'grid', placeItems: 'center' }}>
                  <span className="small muted">No specimen was rendered.</span>
                </div>
              )}

              <p className="small muted">{look.rationale}</p>

              <div className="actions">
                <a
                  className="button"
                  href={look.specimenUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={look.specimenUrl ? undefined : { pointerEvents: 'none', opacity: 0.5 }}
                >
                  Open full size
                </a>
                <button
                  data-primary={look.id === decision.recommendation.directionId}
                  disabled={busy}
                  onClick={() => void send({ action: 'accept', lookId: look.id })}
                >
                  Build on this
                </button>
              </div>
            </div>
          ))}
        </div>

        <p className="small muted" style={{ marginTop: 10 }}>
          {decision.recommendation.reason}
        </p>

        {decision.dropped.length > 0 ? (
          <>
            <h2>Not offered</h2>
            <ul className="findings small">
              {decision.dropped.map((dropped) => (
                <li key={dropped.id}>
                  <strong>{dropped.label}</strong> — {dropped.reason}
                  <ul className="findings">
                    {dropped.blocking.slice(0, 3).map((finding, index) => (
                      <li key={index} className="muted">
                        {finding.message}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        <div className="actions" style={{ marginTop: 20 }}>
          <button disabled={busy} onClick={() => void send({ action: 'regenerate' })}>
            Show me three different ones
          </button>
        </div>
        {failed ? <p style={{ color: 'var(--warn)' }}>{failed}</p> : null}
      </>
    )
  }

  if (decision.kind === 'refine-stalled') {
    const summary = stallSummary(decision)
    return (
      <>
        <h1>{decision.component}</h1>
        <p className="muted">{summary.headline}</p>

        <div className="notice" data-tone="warn">
          <p className="small">
            Three automatic rounds is the cap, and it is visible on purpose. An agent
            that quietly burns twenty model calls on a problem it is not converging on
            is worse than one that says it is stuck — you usually know the constraint
            that would unblock it.
          </p>
          <ul className="findings small">
            {summary.attempts.map((attempt) => (
              <li key={attempt.round}>
                <strong>Round {attempt.round}</strong>
                {attempt.notes ? <> · “{attempt.notes}”</> : null} — {attempt.outcome}
              </li>
            ))}
          </ul>
        </div>

        {summary.blocking.length > 0 ? (
          <>
            <h2>What would not clear</h2>
            <ul className="findings small">
              {summary.blocking.map((finding, index) => (
                <li key={index}>
                  <span className="badge" data-tone="warn">
                    {severityLabel(finding.severity)}
                  </span>{' '}
                  <code>{finding.rule}</code> — {finding.message}
                  <div className="muted">fix: {finding.fix}</div>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        <div className="actions" style={{ marginTop: 20 }}>
          <button
            data-primary="true"
            disabled={busy}
            onClick={() => void send({ action: 'accept-anyway' })}
          >
            Take the best attempt
          </button>
          <button disabled={busy} onClick={() => void send({ action: 'abandon' })}>
            Abandon this pass
          </button>
        </div>
        {failed ? <p style={{ color: 'var(--warn)' }}>{failed}</p> : null}
      </>
    )
  }

  const cards = cardsFor(decision)

  return (
    <>
      <h1>{decision.component}</h1>
      <p className="muted">
        {roundLabel(decision)} · “{decision.brief}”
      </p>

      {decision.note ? (
        <div className="notice" style={{ marginBottom: 20 }}>
          <p className="small" style={{ margin: 0 }}>
            {decision.note}
          </p>
        </div>
      ) : null}

      <div className="cards">
        {cards.map((card) => (
          <div className="card" key={card.id} data-recommended={card.recommended}>
            <div>
              <h3>{card.label}</h3>
              {card.recommended ? (
                <span className="badge" data-tone="accent">
                  {recommendationHeading(decision)}
                </span>
              ) : null}
            </div>

            <PreviewFrame src={card.previewUrl} title={`${card.label} preview`} />

            <p className="small muted">{card.rationale}</p>
            <Score score={card.score} />

            {card.advisories.length > 0 ? (
              <ul className="findings small">
                {card.advisories.map((finding, index) => (
                  <li key={index}>
                    <span className="badge">{severityLabel(finding.severity)}</span>{' '}
                    {finding.message}
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="actions">
              <button
                data-primary={card.recommended}
                disabled={busy}
                onClick={() => void send({ action: 'accept', directionId: card.id })}
              >
                Use this
              </button>
              <button
                disabled={busy || notes.trim().length === 0}
                onClick={() =>
                  void send({ action: 'accept-with-notes', directionId: card.id, notes })
                }
              >
                Use with notes
              </button>
            </div>
          </div>
        ))}
      </div>

      <p className="small muted" style={{ marginTop: 10 }}>
        {decision.recommendation.reason}
      </p>

      {decision.dropped.length > 0 ? (
        <>
          <h2>Not offered</h2>
          <p className="small muted">
            Two real options beat three where one is broken — but you are told, rather
            than quietly shown two.
          </p>
          <ul className="findings small">
            {decision.dropped.map((dropped) => (
              <li key={dropped.id}>
                <strong>{dropped.label}</strong> — {dropped.reason}
                <ul className="findings">
                  {dropped.blocking.slice(0, 3).map((finding, index) => (
                    <li key={index} className="muted">
                      <span className="badge" data-tone="warn">
                        {severityLabel(finding.severity)}
                      </span>{' '}
                      <code>{finding.rule}</code> — {finding.message}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <h2>Ask for changes</h2>
      <p className="small muted">
        This planner acts on a vocabulary, not free text:{' '}
        {decision.understoodNotes.map((word, index) => (
          <span key={word}>
            {index > 0 ? ', ' : ''}
            <code>{word}</code>
          </span>
        ))}
        . Anything else and it will say so rather than spending a round pretending.
      </p>
      <label htmlFor="notes">Notes</label>
      <textarea
        id="notes"
        rows={2}
        value={notes}
        placeholder="rounder, tighter"
        onChange={(event) => setNotes(event.target.value)}
      />
      <div className="actions" style={{ marginTop: 10 }}>
        <button
          disabled={busy || notes.trim().length === 0}
          onClick={() => void send({ action: 'revise-all', notes })}
        >
          Revise all {cards.length}
        </button>
      </div>
      {failed ? <p style={{ color: 'var(--warn)' }}>{failed}</p> : null}
    </>
  )
}
