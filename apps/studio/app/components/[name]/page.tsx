import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Canvas } from '@/components/Canvas'
import { CodeView } from '@/components/CodeView'
import { RefinePanel } from '@/components/RefinePanel'
import {
  buildComponentPreview, groupFiles, readCharter, readComponent, readFile,
} from '@/lib/system'

const TABS = ['canvas', 'code', 'tokens', 'refine'] as const
const TAB_LABELS: Record<(typeof TABS)[number], string> = {
  canvas: 'Canvas',
  code: 'Code',
  tokens: 'Tokens',
  refine: 'Refine',
}
type Tab = (typeof TABS)[number]

/**
 * One component, three ways of looking at it: running, as source, and as the
 * tokens a consumer would override.
 */
export default async function ComponentPage({
  params,
  searchParams,
}: {
  params: Promise<{ name: string }>
  searchParams: Promise<{ tab?: string; file?: string }>
}) {
  const { name } = await params
  const query = await searchParams

  const component = await readComponent(name)
  if (!component) notFound()

  const tab: Tab = TABS.includes(query.tab as Tab) ? (query.tab as Tab) : 'canvas'
  const groups = groupFiles(component.files)
  const selected = query.file ?? groups[0]?.files[0] ?? null

  const [preview, file, tokensCss, charter] = await Promise.all([
    tab === 'canvas' ? buildComponentPreview(name) : Promise.resolve(null),
    tab === 'code' && selected ? readFile(name, selected) : Promise.resolve(null),
    tab === 'tokens' ? readFile(name, 'tokens.css') : Promise.resolve(null),
    tab === 'refine' ? readCharter() : Promise.resolve(null),
  ])

  const href = (next: Tab) => `/components/${name}?tab=${next}`

  return (
    <>
      <h1>{component.displayName}</h1>
      <p className="lede">
        {component.brief ?? `The ${component.ariaPattern ?? 'component'} pattern.`}
      </p>

      <div className="badges" style={{ marginTop: 10 }}>
        {component.ariaPattern ? (
          <span className="badge">{component.ariaPattern}</span>
        ) : null}
        {component.primitive ? (
          <span className="badge">{component.primitive}</span>
        ) : null}
        {component.direction ? (
          <span className="badge" data-tone="accent">
            {component.direction.label}
          </span>
        ) : null}
        {component.verified?.typecheck ? <span className="badge" data-tone="ok">typechecks</span> : null}
        {component.verified?.rendered ? (
          <span className="badge" data-tone="ok">rendered in both schemes</span>
        ) : (
          <span className="badge" data-tone="warn">rendering skipped</span>
        )}
        {component.verified?.behaviour ? (
          <span className="badge" data-tone="ok">
            {component.verified.behaviour} contract
          </span>
        ) : null}
        {/*
          The score this rendering was given, not one inherited from an
          earlier version of the component. A refinement rewrites it, and
          when tier 2 did not run it is removed rather than left behind.
        */}
        {component.judged?.source === 'judge' ? (
          <span className="badge" data-tone="accent" title={component.judged.reason}>
            judged {component.judged.score}/100
          </span>
        ) : component.judged ? (
          <span className="badge" title={component.judged.reason}>
            not judged
          </span>
        ) : null}
      </div>

      <nav className="tabs">
        {TABS.map((value) => (
          <Link key={value} href={href(value)} data-active={tab === value}>
            {TAB_LABELS[value]}
          </Link>
        ))}
      </nav>

      {tab === 'canvas' ? (
        preview ? (
          <Canvas src={preview} title={`${component.displayName} preview`} />
        ) : (
          <div className="notice" data-tone="warn">
            <p className="small" style={{ margin: 0 }}>
              The preview could not be built. That is usually the engine running
              without a preview origin, or a component whose sources were edited
              by hand and no longer bundle.
            </p>
          </div>
        )
      ) : null}

      {tab === 'code' ? (
        <div className="code-layout">
          <div className="file-list">
            {groups.map((group) => (
              <div key={group.label}>
                <div className="group-label">{group.label}</div>
                {group.files.map((path) => (
                  <Link
                    key={path}
                    href={`/components/${name}?tab=code&file=${encodeURIComponent(path)}`}
                    data-active={path === selected}
                  >
                    {path}
                  </Link>
                ))}
              </div>
            ))}
          </div>
          {file ? (
            <CodeView file={file} />
          ) : (
            <div className="empty">Pick a file.</div>
          )}
        </div>
      ) : null}

      {tab === 'tokens' ? (
        <>
          <p className="small muted" style={{ maxWidth: '70ch' }}>
            Tier 3 — the override seam. Every value points at a tier-2 semantic
            token, so a consumer themes this component by redefining these and
            nothing else. A literal here is exactly what the token system exists
            to prevent.
          </p>
          <table style={{ marginTop: 12 }}>
            <thead>
              <tr>
                <th>Variants</th>
                <th>States</th>
                <th>Tokens</th>
                <th>Generated</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{component.variants.join(', ') || '—'}</td>
                <td>{component.states.join(', ') || '—'}</td>
                <td>{component.tokenCount}</td>
                <td>
                  {component.generatedAt
                    ? new Date(component.generatedAt).toLocaleString()
                    : '—'}
                </td>
              </tr>
            </tbody>
          </table>

          {tokensCss ? (
            <div style={{ marginTop: 16 }}>
              <CodeView file={tokensCss} />
            </div>
          ) : null}
        </>
      ) : null}

      {tab === 'refine' ? (
        <RefinePanel name={name} charter={charter?.check ?? null} />
      ) : null}
    </>
  )
}
