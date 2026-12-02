import type { ScoreView } from '@/lib/decision'

/**
 * A score, or the visible absence of one.
 *
 * The two render as different *shapes*, not as a number and a dash. A dash in
 * the slot where a number goes reads as "judged, and it scored nothing" —
 * which is a claim nobody made.
 */
export function Score({ score }: { score: ScoreView }) {
  if (score.kind === 'scored') {
    return (
      <div>
        <div className="score">{score.score}</div>
        <div className="axes small muted">
          {score.axes.map((axis) => (
            <span key={axis.axis}>
              {axis.axis} {axis.value}
            </span>
          ))}
        </div>
        <p className="small muted">{score.reason}</p>
      </div>
    )
  }

  return (
    <div className="unjudged">
      <span className="badge">Not judged</span>
      <p className="small muted" style={{ marginTop: 6 }}>
        {score.reason}
      </p>
    </div>
  )
}
