'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

const DEFAULTS = {
  charterPath: 'out/charter.json',
  brief: 'Button: primary, secondary, ghost',
  outDir: 'out/system',
  packageName: '@acme/ui',
  artefactRoot: 'out/runs',
}

export function StartForm() {
  const router = useRouter()
  const [fields, setFields] = useState(DEFAULTS)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)

  const set = (key: keyof typeof DEFAULTS) => (event: { target: { value: string } }) =>
    setFields((previous) => ({ ...previous, [key]: event.target.value }))

  const start = async () => {
    setBusy(true)
    setFailed(null)
    try {
      const response = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...fields,
          previewOrigin: process.env.NEXT_PUBLIC_PREVIEW_ORIGIN ?? 'http://127.0.0.1:4312',
          studioOrigin: window.location.origin,
        }),
      })
      const run = (await response.json()) as { runId?: string; error?: string }
      if (!response.ok || !run.runId) throw new Error(run.error ?? 'The engine refused that.')
      router.push(`/runs/${run.runId}`)
    } catch (error) {
      setFailed((error as Error).message)
      setBusy(false)
    }
  }

  return (
    <>
      <label htmlFor="brief">Brief</label>
      <input id="brief" value={fields.brief} onChange={set('brief')} />

      <label htmlFor="charter">Charter</label>
      <input id="charter" value={fields.charterPath} onChange={set('charterPath')} />

      <label htmlFor="out">Output package</label>
      <input id="out" value={fields.outDir} onChange={set('outDir')} />

      <div className="actions" style={{ marginTop: 16 }}>
        <button data-primary="true" disabled={busy} onClick={() => void start()}>
          {busy ? 'Generating and checking…' : 'Start a pass'}
        </button>
      </div>
      {failed ? <p style={{ color: 'var(--warn)' }}>{failed}</p> : null}
    </>
  )
}
