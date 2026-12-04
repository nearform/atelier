import type { RefineJudgement } from '@/lib/system'

/**
 * Whether the refinement helped.
 *
 * The one question a person actually has after pressing apply, and until the
 * judge ran on refinements there was no way to answer it: the component was
 * scored once, when it was born, and every change after that was unmeasured.
 *
 * Three states, rendered as three different shapes rather than as a number
 * that is sometimes missing:
 *
 * - **moved** — two judgements, so a delta exists and is the headline.
 * - **scored, not compared** — this rendering was judged but the one it
 *   replaced was not, so there is no delta. Shown as a score with a reason,
 *   never as a delta of zero.
 * - **not judged** — tier 2 did not run. The absence carries its own sentence
 *   (ADR-0016), which is the same sentence every other surface shows.
 */
export function Movement({ judged }: { judged?: RefineJudgement }) {
  if (!judged) return null

  const { movement, after, before, note } = judged

  if (movement) {
    const sign = movement.delta > 0 ? '+' : ''
    const tone =
      movement.direction === 'better' ? 'ok' : movement.direction === 'worse' ? 'warn' : undefined

    return (
      <div className="notice" data-tone={tone} style={{ marginTop: 10 }}>
        <p className="small" style={{ margin: '0 0 6px' }}>
          <strong>
            {movement.before} → {movement.after} ({sign}
            {movement.delta})
          </strong>{' '}
          {movement.direction === 'held'
            ? '— the same score as before. The judge saw no difference it could name.'
            : movement.direction === 'better'
              ? '— the judge scored this rendering higher than the one it replaced.'
              : '— the judge scored this rendering lower than the one it replaced.'}
        </p>
        <div className="axes small muted">
          {movement.axes.map((axis) => (
            <span key={axis.axis}>
              {axis.axis} {axis.before}→{axis.after}
              {axis.delta !== 0 ? ` (${axis.delta > 0 ? '+' : ''}${axis.delta})` : ''}
            </span>
          ))}
        </div>
        {after?.source === 'judge' ? (
          <p className="small muted" style={{ margin: '6px 0 0' }}>
            {after.reason}
          </p>
        ) : null}
      </div>
    )
  }

  if (after?.source === 'judge') {
    return (
      <div className="notice" style={{ marginTop: 10 }}>
        <p className="small" style={{ margin: '0 0 6px' }}>
          <strong>{after.score}/100</strong> — judged, but there is nothing to compare it
          with:{' '}
          {before === null
            ? 'this component was generated before anything recorded a score.'
            : 'the rendering it replaced was never judged.'}
        </p>
        <div className="axes small muted">
          {(['hierarchy', 'clarity', 'craft'] as const).map((axis) => (
            <span key={axis}>
              {axis} {after[axis]}
            </span>
          ))}
        </div>
        <p className="small muted" style={{ margin: '6px 0 0' }}>
          {after.reason}
        </p>
      </div>
    )
  }

  return (
    <div className="notice" style={{ marginTop: 10 }}>
      <span className="badge">Not judged</span>
      <p className="small muted" style={{ margin: '6px 0 0' }}>
        {after?.source === 'abstained' ? after.reason : note}
      </p>
    </div>
  )
}
