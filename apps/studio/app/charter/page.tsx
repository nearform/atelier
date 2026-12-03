import { CharterForm } from '@/components/CharterForm'
import { readCharter } from '@/lib/system'

/**
 * The design rules every component is generated against.
 *
 * One page, because the charter is one object and the five families are
 * decided together — that is the whole premise of an archetype (ADR-0018).
 */
export default async function CharterPage() {
  const charter = await readCharter()

  if (!charter) {
    return (
      <>
        <h1>Charter</h1>
        <p className="lede">The design rules every component is generated against.</p>
        <div className="notice" data-tone="warn" style={{ marginTop: 16 }}>
          <p className="small" style={{ margin: 0 }}>
            No charter was found for this system. The engine looks at{' '}
            <code>ATELIER_CHARTER</code>, then <code>charter.json</code> inside the
            package, then beside it. Until one exists this page is read-only and
            components cannot be regenerated — a charter invented from defaults
            would regenerate your system against values nobody chose.
          </p>
        </div>
      </>
    )
  }

  return (
    <>
      <h1>Charter</h1>
      <p className="lede">
        The design rules every component is generated against. Check what an edit
        would do before you save it.
      </p>
      {charter.check.verdict === 'foreign' ? (
        <div className="notice" data-tone="warn" style={{ marginTop: 16 }}>
          <p className="small" style={{ margin: '0 0 6px' }}>
            <strong>This is not the charter that built this package.</strong>
          </p>
          <p className="small" style={{ margin: 0 }}>
            {charter.check.reason} Refining a component would regenerate it against
            these rules while every other component keeps the old ones, so that is
            refused. Point <code>ATELIER_CHARTER</code> at the right file, or run a
            fresh pass — a pass writes its charter into the package it produces.
          </p>
        </div>
      ) : charter.check.verdict === 'ahead' ? (
        <div className="notice" data-tone="accent" style={{ marginTop: 16 }}>
          <p className="small" style={{ margin: 0 }}>
            <strong>The package is behind this charter.</strong>{' '}
            {charter.check.reason} Each component picks the change up when you refine
            it; until then it is still built from the older rules.
          </p>
        </div>
      ) : null}
      <CharterForm
        fields={charter.fields}
        path={charter.location.path}
        via={charter.location.via}
      />
    </>
  )
}
