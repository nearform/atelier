import { SystemRefinePanel } from '@/components/SystemRefinePanel'
import { readCharter, readSystem } from '@/lib/system'

/**
 * One decision, applied to the whole library.
 *
 * The per-component Refine tab is for a component that is wrong on its own.
 * This is for the case that is actually common — the system should be tighter
 * — and it exists because doing that one component at a time is how a library
 * ends up with seven things that agree and one that does not.
 */
export default async function RefineSystemPage() {
  const [system, charter] = await Promise.all([readSystem(), readCharter()])

  if (!system) {
    return (
      <>
        <h1>Refine the system</h1>
        <div className="notice" data-tone="warn" style={{ marginTop: 16 }}>
          <p className="small" style={{ margin: 0 }}>
            The engine is not answering, so there is no library to refine.
          </p>
        </div>
      </>
    )
  }

  if (system.components.length === 0) {
    return (
      <>
        <h1>Refine the system</h1>
        <p className="lede">Nothing has been generated yet.</p>
      </>
    )
  }

  return (
    <>
      <h1>Refine the system</h1>
      <p className="lede">
        One change, applied to all {system.components.length} components in{' '}
        <code>{system.packageName}</code> — written all together or not at all.
      </p>
      <SystemRefinePanel charter={charter?.check ?? null} />
    </>
  )
}
