import { useState } from 'react'

/**
 * The div that thinks it is a button.
 *
 * Right role, right tabindex, a visible focus ring, an accessible name, and a
 * click handler that works perfectly with a mouse. axe passes it. Contrast
 * passes it. It is in half the component libraries on npm.
 *
 * Press Space on it and the page scrolls.
 */
export const stories = []

export function interaction() {
  const [count, setCount] = useState(0)

  return (
    <div
      className="at-naivebutton"
      role="button"
      tabIndex={0}
      onClick={() => setCount((n) => n + 1)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '10px 16px',
        minHeight: 44,
        borderRadius: 8,
        background: '#3a56d4',
        color: '#ffffff',
        cursor: 'pointer',
        userSelect: 'none',
      }}
    >
      Save changes ({count})
    </div>
  )
}
