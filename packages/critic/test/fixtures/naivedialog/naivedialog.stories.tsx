import { useState } from 'react'

/**
 * A dialog built the way everyone builds one before they read the pattern.
 * It opens. It looks right. Every behavioural requirement is missing:
 * no focus move, no trap, no backdrop, no Escape, no focus restore.
 */
export const stories = []

export function interaction() {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button className="at-naivedialog-trigger" onClick={() => setOpen(true)}>
        Open
      </button>
      <button className="outside-me">Outside</button>
      {open ? (
        <div className="at-naivedialog-content" role="dialog" aria-modal="true">
          <h2>Delete workspace</h2>
          <button className="at-naivedialog-close" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </div>
      ) : null}
    </div>
  )
}
