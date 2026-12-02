import { useState } from 'react'

/**
 * A switch with two independent defects, both invisible to every other check.
 *
 * It has no keyboard handling at all — Space does nothing. And when a mouse
 * user clicks it, the track slides and the colour changes, because the styling
 * is driven by `data-checked`. `aria-checked` never moves off the value it was
 * rendered with.
 *
 * So a sighted mouse user sees a switch that works, and a screen-reader user
 * is told it is off for the entire session, no matter how many times it is
 * turned on.
 */
export const stories = []

export function interaction() {
  const [on, setOn] = useState(false)

  return (
    <span
      className="at-naiveswitch"
      role="switch"
      // Rendered once, from the initial state, and never updated.
      aria-checked="false"
      aria-label="Notifications"
      tabIndex={0}
      data-checked={on ? '' : undefined}
      onClick={() => setOn((value) => !value)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        width: 44,
        height: 24,
        minHeight: 44,
        padding: 2,
        borderRadius: 999,
        background: on ? '#3a56d4' : '#9aa2af',
        cursor: 'pointer',
      }}
    >
      <span
        className="at-naiveswitch-thumb"
        style={{
          display: 'block',
          width: 20,
          height: 20,
          borderRadius: 999,
          background: '#ffffff',
          transform: on ? 'translateX(20px)' : 'none',
        }}
      />
    </span>
  )
}
