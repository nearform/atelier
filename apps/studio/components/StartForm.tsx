'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { Pass } from '@/lib/engine'

const PREVIEW_ORIGIN = process.env.NEXT_PUBLIC_PREVIEW_ORIGIN ?? 'http://127.0.0.1:4312'

function useStart(pass: Pass) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)

  const start = async (input: Record<string, unknown>) => {
    setBusy(true)
    setFailed(null)
    try {
      const response = await fetch(`/api/runs/${pass}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...input,
          previewOrigin: PREVIEW_ORIGIN,
          studioOrigin: window.location.origin,
        }),
      })
      const run = (await response.json()) as { runId?: string; error?: string }
      if (!response.ok || !run.runId) throw new Error(run.error ?? 'The engine refused that.')
      router.push(`/runs/${pass}/${run.runId}`)
    } catch (error) {
      setFailed((error as Error).message)
      setBusy(false)
    }
  }

  return { start, busy, failed }
}

/**
 * The system pass.
 *
 * Deliberately the first thing on the page: a component generated before
 * there is a charter is a component generated against somebody's defaults.
 */
export function StartSystem() {
  const { start, busy, failed } = useStart('system')
  const [name, setName] = useState('Northwind')
  const [brand, setBrand] = useState('#5b5bd6')

  return (
    <>
      <label htmlFor="name">System name</label>
      <input id="name" value={name} onChange={(e) => setName(e.target.value)} />

      <label htmlFor="brand">Brand colour</label>
      <input id="brand" value={brand} onChange={(e) => setBrand(e.target.value)} />

      <div className="actions" style={{ marginTop: 16 }}>
        <button
          data-primary="true"
          disabled={busy}
          onClick={() =>
            void start({
              name,
              brand,
              artefactRoot: 'out/runs',
              charterOut: 'out/charter.json',
            })
          }
        >
          {busy ? 'Compiling three looks…' : 'Propose three looks'}
        </button>
      </div>
      {failed ? <p style={{ color: 'var(--warn)' }}>{failed}</p> : null}
    </>
  )
}

/**
 * `systemDir` comes from the engine, so a component lands in the same package
 * the library is reading. Two places deciding where the output goes is how a
 * library ends up empty while the files are on disk somewhere else.
 */
export function StartComponent({ systemDir }: { systemDir?: string }) {
  const { start, busy, failed } = useStart('component')
  const [brief, setBrief] = useState('Button: primary, secondary, ghost')
  const [charterPath, setCharterPath] = useState('out/charter.json')
  const outDir = systemDir ?? 'out/system'

  return (
    <>
      <label htmlFor="brief">Brief</label>
      <input id="brief" value={brief} onChange={(e) => setBrief(e.target.value)} />

      <label htmlFor="charter">Charter</label>
      <input
        id="charter"
        value={charterPath}
        onChange={(e) => setCharterPath(e.target.value)}
      />

      <div className="actions" style={{ marginTop: 16 }}>
        <button
          disabled={busy}
          onClick={() =>
            void start({
              brief,
              charterPath,
              outDir,
              packageName: '@acme/ui',
              artefactRoot: 'out/runs',
            })
          }
        >
          {busy ? 'Generating and checking…' : 'Design a component'}
        </button>
      </div>
      {failed ? <p style={{ color: 'var(--warn)' }}>{failed}</p> : null}
    </>
  )
}
