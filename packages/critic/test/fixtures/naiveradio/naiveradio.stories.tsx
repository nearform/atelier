import { useState } from 'react'

/**
 * A radio group built as N independent buttons. Renders identically to a
 * correct one; every option is its own tab stop and the arrows do nothing.
 */
export const stories = []

const OPTIONS = ['Free', 'Pro', 'Team']

export function interaction() {
  const [value, setValue] = useState('Free')
  return (
    <div className="at-naiveradio-group" role="radiogroup" aria-label="Plan">
      {OPTIONS.map((option) => (
        <button
          key={option}
          className="at-naiveradio"
          role="radio"
          aria-checked={value === option}
          data-checked={value === option ? '' : undefined}
          onClick={() => setValue(option)}
        >
          {option}
        </button>
      ))}
    </div>
  )
}
