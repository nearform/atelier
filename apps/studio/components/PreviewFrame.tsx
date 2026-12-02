'use client'

import { useEffect, useRef, useState } from 'react'
import { parseFromSandbox } from '@atelier/contracts'

/**
 * The component, rendered by the code that was actually generated.
 *
 * The iframe is a different origin and stays that way. Messages arriving from
 * it are untrusted input — generated code is running in there — so the origin
 * is checked first and the body is parsed before anything is done with it. A
 * message that does not parse is dropped, not logged and acted on anyway.
 */
export function PreviewFrame({ src, title }: { src?: string; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(190)
  const [failed, setFailed] = useState<string | null>(null)

  useEffect(() => {
    if (!src) return
    const expected = new URL(src).origin

    const onMessage = (event: MessageEvent) => {
      // Origin first. A schema says what a message is, never where it is from.
      if (event.origin !== expected) return
      if (event.source !== frame.current?.contentWindow) return

      const message = parseFromSandbox(event.data)
      if (!message) return

      if (message.type === 'error') setFailed(message.message)
      else setHeight(Math.min(Math.max(message.height, 120), 520))
    }

    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [src])

  if (!src) {
    return (
      <div className="frame" style={{ display: 'grid', placeItems: 'center' }}>
        <span className="small muted">No preview was built for this option.</span>
      </div>
    )
  }

  return (
    <>
      <iframe
        ref={frame}
        className="frame"
        style={{ height }}
        src={src}
        title={title}
        // allow-same-origin is what lets the sandbox keep its *own* origin
        // rather than becoming an opaque one. It is still a different origin
        // from this page, which is the boundary that matters.
        sandbox="allow-scripts allow-same-origin"
      />
      {failed ? (
        <p className="small" style={{ color: 'var(--warn)' }}>
          The preview reported an error: {failed}
        </p>
      ) : null}
    </>
  )
}
