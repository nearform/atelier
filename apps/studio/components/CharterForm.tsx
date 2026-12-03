'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { CharterEditResult, CharterFieldValue, EditReport } from '@/lib/system'

const GROUPS: Array<{ id: CharterFieldValue['group']; label: string; blurb: string }> = [
  { id: 'identity', label: 'Identity', blurb: 'What the system is called.' },
  { id: 'colour', label: 'Colour', blurb: 'Hue and chroma; the ramp supplies lightness.' },
  { id: 'type', label: 'Typography', blurb: 'One size and one ratio produce the whole scale.' },
  { id: 'shape', label: 'Shape', blurb: 'The rounded-or-not question, in three sizes.' },
  { id: 'space', label: 'Space', blurb: 'Every step is a multiple of the base.' },
  { id: 'motion', label: 'Motion', blurb: 'How quickly things settle.' },
]

const TONE: Record<EditReport['verdict'], 'ok' | 'warn' | 'accent'> = {
  unaffected: 'ok',
  advisory: 'accent',
  breaking: 'warn',
}

/**
 * Editing the charter, with the consequence shown before the save.
 *
 * The three verdicts already existed — `reportCharterEdit` has computed them
 * since M4 — and until now the only way to see one was a CLI command. The
 * form's job is to make *checking* the cheap default and *saving* the
 * deliberate act, rather than the other way round.
 */
export function CharterForm({
  fields,
  path,
  via,
}: {
  fields: CharterFieldValue[]
  path: string
  via: 'env' | 'system' | 'beside'
}) {
  const router = useRouter()
  const [edits, setEdits] = useState<Record<string, string | number>>({})
  const [busy, setBusy] = useState<'checking' | 'saving' | null>(null)
  const [result, setResult] = useState<CharterEditResult | null>(null)
  const [problems, setProblems] = useState<string[] | null>(null)

  const dirty = Object.keys(edits).length > 0
  const current = useMemo(
    () => new Map(fields.map((field) => [field.key, field.value])),
    [fields],
  )

  const change = (key: string, value: string | number) => {
    setResult(null)
    setProblems(null)
    setEdits((previous) => {
      const next = { ...previous }
      // Typing a value back to what it was is not an edit.
      if (String(current.get(key)) === String(value)) delete next[key]
      else next[key] = value
      return next
    })
  }

  const send = async (where: 'preview' | 'save') => {
    setBusy(where === 'preview' ? 'checking' : 'saving')
    setProblems(null)
    try {
      const response = await fetch(
        where === 'preview' ? '/api/system/charter/preview' : '/api/system/charter',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(edits),
        },
      )
      const body = (await response.json()) as CharterEditResult & { problems?: string[] }
      if (!response.ok) {
        setProblems(body.problems ?? ['The engine refused the edit.'])
        return
      }
      setResult(body)
      if (where === 'save') {
        setEdits({})
        router.refresh()
      }
    } catch {
      setProblems(['The engine is not answering.'])
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="workbench">
      <section className="panel" style={{ gridColumn: '1 / -1' }}>
        <p className="small muted" style={{ margin: 0 }}>
          Editing <code>{path}</code>
          {via === 'env' ? ' (from ATELIER_CHARTER)' : via === 'beside' ? ' (beside the package)' : ''}.
          These are the values worth offering, not the whole charter — everything
          else is still editable in the file.
        </p>
      </section>

      {GROUPS.map((group) => {
        const mine = fields.filter((field) => field.group === group.id)
        if (!mine.length) return null
        return (
          <section key={group.id} className="panel">
            <h3>{group.label}</h3>
            <p className="small muted" style={{ marginTop: -4 }}>
              {group.blurb}
            </p>
            {mine.map((field) => (
              <Field
                key={field.key}
                field={field}
                value={edits[field.key] ?? field.value}
                dirty={field.key in edits}
                onChange={(value) => change(field.key, value)}
              />
            ))}
          </section>
        )
      })}

      <section className="panel" style={{ gridColumn: '1 / -1' }}>
        <div className="row">
          <button
            type="button"
            disabled={!dirty || busy !== null}
            onClick={() => send('preview')}
          >
            {busy === 'checking' ? 'Checking…' : 'Check impact'}
          </button>
          <button
            type="button"
            className="primary"
            disabled={!dirty || busy !== null}
            onClick={() => send('save')}
          >
            {busy === 'saving' ? 'Saving…' : 'Save charter'}
          </button>
          {dirty ? (
            <span className="small muted">
              {Object.keys(edits).length} change{Object.keys(edits).length === 1 ? '' : 's'}{' '}
              pending.
            </span>
          ) : null}
        </div>

        <p className="small muted" style={{ marginTop: 8 }}>
          Saving writes the charter and keeps the previous copy beside it. It does
          not regenerate anything — components change when you refine them.
        </p>

        {problems ? (
          <div className="notice" data-tone="warn" style={{ marginTop: 12 }}>
            <p className="small" style={{ margin: '0 0 6px' }}>
              Refused. Nothing was written.
            </p>
            <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
              {problems.map((problem, index) => (
                <li key={index}>{problem}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {result ? <Impact result={result} /> : null}
      </section>
    </div>
  )
}

function Impact({ result }: { result: CharterEditResult }) {
  const { report } = result
  return (
    <div style={{ marginTop: 16 }}>
      <div className="row">
        <span className="badge" data-tone={TONE[report.verdict]}>
          {report.verdict}
        </span>
        <span className="small">
          {result.written ? 'Saved.' : 'Not saved — this is what it would do.'}
        </span>
      </div>
      <p className="small" style={{ maxWidth: '72ch' }}>
        {report.summary}
      </p>
      {report.components.length ? (
        <table style={{ marginTop: 8 }}>
          <thead>
            <tr>
              <th>Component</th>
              <th>Verdict</th>
              <th>Why</th>
            </tr>
          </thead>
          <tbody>
            {report.components.map((impact) => (
              <tr key={impact.component}>
                <td>{impact.component}</td>
                <td>
                  <span className="badge" data-tone={TONE[impact.verdict]}>
                    {impact.verdict}
                  </span>
                </td>
                <td className="small">{impact.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  )
}

function Field({
  field,
  value,
  dirty,
  onChange,
}: {
  field: CharterFieldValue
  value: string | number
  dirty: boolean
  onChange: (value: string | number) => void
}) {
  return (
    <label className="field" data-dirty={dirty}>
      <span>
        {field.label}
        {field.unit ? <span className="muted"> ({field.unit})</span> : null}
      </span>

      {field.kind === 'colour' ? (
        // Two controls for one value, so they cannot share the label: a
        // wrapping <label> would name both "Brand colour" and a screen reader
        // would announce two identically-named fields. Each gets its own.
        <span className="row">
          <input
            type="color"
            aria-label={`${field.label}, colour picker`}
            value={String(value)}
            onChange={(event) => onChange(event.target.value)}
          />
          <input
            type="text"
            aria-label={`${field.label}, hex value`}
            value={String(value)}
            spellCheck={false}
            onChange={(event) => onChange(event.target.value)}
          />
        </span>
      ) : field.kind === 'choice' ? (
        <select value={String(value)} onChange={(event) => onChange(event.target.value)}>
          {field.choices?.map((choice) => (
            <option key={choice} value={choice}>
              {choice}
            </option>
          ))}
        </select>
      ) : field.kind === 'number' ? (
        <input
          type="number"
          value={Number(value)}
          min={field.min}
          max={field.max}
          step={field.step ?? 1}
          onChange={(event) => onChange(Number(event.target.value))}
        />
      ) : (
        <input
          type="text"
          value={String(value)}
          onChange={(event) => onChange(event.target.value)}
        />
      )}

      <span className="small muted">{field.help}</span>
    </label>
  )
}
