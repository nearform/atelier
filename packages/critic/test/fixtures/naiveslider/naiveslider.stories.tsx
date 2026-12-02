import { useRef, useState } from 'react'

/**
 * The slider almost everyone ships first: drag works, so it looks finished.
 * It has the right role, the right min/max/valuenow, and renders correctly.
 * From the keyboard it does nothing at all.
 */
export const stories = []

export function interaction() {
  const [value, setValue] = useState(40)
  const track = useRef<HTMLDivElement>(null)

  const drag = (event: React.PointerEvent) => {
    const box = track.current?.getBoundingClientRect()
    if (!box) return
    setValue(Math.round(((event.clientX - box.left) / box.width) * 100))
  }

  return (
    <div className="at-naiveslider">
      <div
        ref={track}
        className="at-naiveslider-track"
        style={{ width: 200, height: 4, background: '#ccc', position: 'relative' }}
        onPointerDown={drag}
      >
        <div
          className="at-naiveslider-thumb"
          role="slider"
          tabIndex={0}
          aria-label="Volume"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={value}
          style={{
            position: 'absolute',
            left: `${value}%`,
            width: 16,
            height: 16,
            top: -6,
            borderRadius: '50%',
            background: '#333',
          }}
        />
      </div>
    </div>
  )
}
