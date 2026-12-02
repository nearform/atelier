import Link from 'next/link'
import { DecisionView } from '@/components/DecisionView'
import { readRun } from '@/lib/engine'

/**
 * A run, rendered from whatever its snapshot currently says.
 *
 * There is no client-side run state to lose, which is why refreshing this page
 * costs nothing and why a link to it still works tomorrow (ADR-0005).
 */
export default async function RunPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params

  let run
  try {
    run = await readRun(runId)
  } catch (error) {
    return (
      <>
        <h1>That run could not be read</h1>
        <p className="muted">{(error as Error).message}</p>
        <Link href="/">Start another</Link>
      </>
    )
  }

  if (run.decision) return <DecisionView runId={runId} decision={run.decision} />

  if (run.status === 'success' && run.result) {
    return (
      <>
        <h1>{run.result.ok ? 'Written' : 'Nothing written'}</h1>
        <p className="muted">{run.result.outcome}</p>
        {run.result.files.length > 0 ? (
          <ul className="findings small">
            {run.result.files.map((file) => (
              <li key={file}>
                <code>{file}</code>
              </li>
            ))}
          </ul>
        ) : null}
        <p>
          <Link href="/">Design another component</Link>
        </p>
      </>
    )
  }

  return (
    <>
      <h1>Working</h1>
      <p className="muted">
        The run is {run.status}. Three directions are being generated and checked.
      </p>
      <p className="small muted">
        Nothing is held in this page, so refreshing is safe — and so is closing it.
      </p>
    </>
  )
}
