/**
 * The fake input.
 *
 * A styled div with `role="textbox"`, a tab stop, a label and a focus ring —
 * and no `contenteditable`, so there is nothing to type into. It is announced
 * to a screen reader as an editable text field. It is not one.
 *
 * Every check in the suite passes it: it has an accessible name, it meets the
 * target size, its contrast is fine, it takes focus and shows a ring.
 */
export const stories = []

export function interaction() {
  return (
    <div
      className="at-naivetextbox"
      role="textbox"
      aria-label="Email"
      tabIndex={0}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        minWidth: 240,
        minHeight: 44,
        padding: '10px 12px',
        border: '1px solid #9aa2af',
        borderRadius: 8,
        background: '#ffffff',
        color: '#15171a',
      }}
    >
      you@example.com
    </div>
  )
}
