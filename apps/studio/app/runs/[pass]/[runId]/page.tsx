import Link from 'next/link'
import { DecisionView } from '@/components/DecisionView'
import { readRun, type Pass } from '@/lib/engine'

/**
 * A run, rendered from whatever its snapshot currently says.
 *
 * There is no client-side run state to lose, which is why refreshing this page
 * costs nothing and why a link to it still works tomorrow (ADR-0005).
 */
export default async function RunPage({
  params,
}: {
  params: Promise<{ pass: string; runId: string }>
}) {
  const { pass, runId } = await params
  if (pass !== 'component' && pass !== 'system') {
    return (
      <>
        <h1>No such pass</h1>
        <Link href="/">Start again</Link>
      </>
    )
  }

  let run
  try {
    run = await readRun(pass as Pass, runId)
  } catch (error) {
    return (
      <>
        <h1>That run could not be read</h1>
        <p className="muted">{(error as Error).message}</p>
        <Link href="/">Start another</Link>
      </>
    )
  }

  if (run.decision) {
    return <DecisionView pass={pass as Pass} runId={runId} decision={run.decision} />
  }

  if (run.status === 'success' && run.result) {
    const result = run.result
    return (
      <>
        <h1>{result.ok ? 'Done' : 'Nothing written'}</h1>
        <p className="muted">{result.outcome}</p>
        {result.charterPath ? (
          <p className="small">
            <code>{result.charterPath}</code>
          </p>
        ) : null}
        {result.files && result.files.length > 0 ? (
          <ul className="findings small">
            {result.files.map((file) => (
              <li key={file}>
                <code>{file}</code>
              </li>
            ))}
          </ul>
        ) : null}
        <p>
          <Link href="/">Back to the start</Link>
        </p>
      </>
    )
  }

  return (
    <>
      <h1>Working</h1>
      <p className="muted">The run is {run.status}.</p>
      <p className="small muted">
        Nothing is held in this page, so refreshing is safe — and so is closing it.
      </p>
    </>
  )
}
