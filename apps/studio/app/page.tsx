import Link from 'next/link'
import { readSystem } from '@/lib/system'

export default async function Library() {
  const system = await readSystem()

  if (!system) {
    return (
      <>
        <h1>The engine is not answering</h1>
        <p className="lede">
          The studio is a view; the workspace belongs to the engine, and nothing
          here can be read without it. Start it with{' '}
          <code>pnpm --filter @atelier/engine dev</code>.
        </p>
      </>
    )
  }

  if (system.components.length === 0) {
    return (
      <>
        <h1>Library</h1>
        <p className="lede">
          Nothing generated yet. A component pass offers three directions, each
          one through the full gate — contrast, target size, ARIA, focus, token
          discipline and the keyboard contract for the pattern it claims.
        </p>
        <div className="actions" style={{ marginTop: 16 }}>
          <Link className="button" href="/new">
            Design a component
          </Link>
        </div>
      </>
    )
  }

  return (
    <>
      <h1>Library</h1>
      <p className="lede">
        {system.components.length} components in{' '}
        <code>{system.packageName ?? system.dir}</code>. Every one of them was
        generated, typechecked and driven against the contract for the ARIA
        pattern it claims.
      </p>

      <div className="grid" style={{ marginTop: 18 }}>
        {system.components.map((component) => (
          <Link className="card" key={component.name} href={`/components/${component.name}`}>
            <div className="card-head">
              <h3>{component.displayName}</h3>
              {component.direction ? (
                <span className="badge" data-tone="accent">
                  {component.direction.label}
                </span>
              ) : null}
            </div>

            <p className="small muted" style={{ margin: 0 }}>
              {component.variants.length} variant
              {component.variants.length === 1 ? '' : 's'} ·{' '}
              {component.states.length} states · {component.tokenCount} tokens
            </p>

            <div className="badges">
              {component.ariaPattern ? (
                <span className="badge">{component.ariaPattern}</span>
              ) : null}
              {component.verified?.rendered ? (
                <span className="badge" data-tone="ok">
                  rendered
                </span>
              ) : (
                <span className="badge" data-tone="warn">
                  not rendered
                </span>
              )}
              {component.verified?.behaviour ? (
                <span className="badge" data-tone="ok">
                  {component.verified.behaviour} contract
                </span>
              ) : null}
            </div>
          </Link>
        ))}
      </div>
    </>
  )
}
