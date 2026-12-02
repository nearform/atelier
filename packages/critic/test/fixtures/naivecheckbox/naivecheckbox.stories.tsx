import { useState } from 'react'

/**
 * A checkbox that only goes one way.
 *
 * This one handles Space, updates `aria-checked`, and ticks. It is better
 * than the switch beside it in every respect but one: once checked, nothing
 * unchecks it. The handler sets `true` instead of toggling — a one-character
 * mistake that a demo never catches, because a demo checks the box once.
 *
 * A contract that only pressed Space once would pass this.
 */
export const stories = []

export function interaction() {
  const [checked, setChecked] = useState(false)

  return (
    <span
      className="at-naivecheckbox"
      role="checkbox"
      aria-checked={checked}
      aria-label="Accept terms"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === ' ') {
          event.preventDefault()
          // Should be `(value) => !value`.
          setChecked(true)
        }
      }}
      onClick={() => setChecked(true)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 44,
        height: 44,
        border: '1px solid #9aa2af',
        borderRadius: 6,
        background: checked ? '#3a56d4' : '#ffffff',
        color: '#ffffff',
        cursor: 'pointer',
      }}
    >
      {checked ? '✓' : ''}
    </span>
  )
}
