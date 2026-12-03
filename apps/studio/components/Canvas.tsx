'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { parseFromSandbox, type ToSandbox } from '@atelier/contracts'

/**
 * The component, running, with its states on a switch.
 *
 * The sandbox has spoken this protocol since it was built and nothing ever
 * used it: `set-story` and `set-scheme` go in, `ready` and `resize` come
 * back. The host could not send a `set-story` before, because it had no way
 * to know what stories existed — they live in the generated bundle, inside
 * the iframe. `ready` carries them now.
 *
 * Messages arriving from the frame are untrusted: generated code runs in
 * there. The origin is checked first, then the body is parsed, and anything
 * that does not parse is dropped rather than logged and acted on.
 */
export function Canvas({ src, title }: { src: string; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [stories, setStories] = useState<string[]>([])
  const [story, setStory] = useState<string | null>(null)
  const [scheme, setScheme] = useState<'light' | 'dark'>('light')
  const [height, setHeight] = useState(240)
  const [failed, setFailed] = useState<string | null>(null)

  const origin = useMemo(() => {
    try {
      return new URL(src).origin
    } catch {
      return null
    }
  }, [src])

  const send = useCallback(
    (message: ToSandbox) => {
      if (origin) frame.current?.contentWindow?.postMessage(message, origin)
    },
    [origin],
  )

  useEffect(() => {
    if (!origin) return

    const onMessage = (event: MessageEvent) => {
      // Origin first. A schema says what a message is, never where it is from.
      if (event.origin !== origin) return
      if (event.source !== frame.current?.contentWindow) return

      const message = parseFromSandbox(event.data)
      if (!message) return

      if (message.type === 'error') {
        setFailed(message.message)
        return
      }
      setHeight(Math.min(Math.max(message.height, 72), 720))
      if (message.type === 'ready') setStories(message.stories)
    }

    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [origin])

  const pick = (next: string | null) => {
    setStory(next)
    // `null` is "all of them at rest", which is what the bundle shows on load.
    if (next) send({ type: 'set-story', story: next })
    else frame.current?.contentWindow?.location.reload()
  }

  const toggleScheme = (next: 'light' | 'dark') => {
    setScheme(next)
    send({ type: 'set-scheme', scheme: next })
  }

  return (
    <div className="canvas">
      <div className="canvas-bar">
        <label htmlFor="story" style={{ margin: 0 }} className="small">
          State
        </label>
        <select
          id="story"
          value={story ?? ''}
          onChange={(event) => pick(event.target.value || null)}
          disabled={stories.length === 0}
        >
          <option value="">All, at rest</option>
          {stories.map((id) => (
            <option key={id} value={id}>
              {id.replace('--', ' · ')}
            </option>
          ))}
        </select>

        <span className="spacer" />

        {(['light', 'dark'] as const).map((value) => (
          <button
            key={value}
            data-active={scheme === value}
            onClick={() => toggleScheme(value)}
          >
            {value}
          </button>
        ))}

        <a className="button" href={src} target="_blank" rel="noreferrer">
          Open
        </a>
      </div>

      <iframe
        ref={frame}
        style={{ height }}
        src={src}
        title={title}
        // allow-same-origin keeps the sandbox on its *own* origin rather than
        // an opaque one. It is still a different origin from this page, which
        // is the boundary that matters (ADR-0007).
        sandbox="allow-scripts allow-same-origin"
      />

      {failed ? (
        <p className="small" style={{ color: 'var(--warn)', padding: '8px 12px', margin: 0 }}>
          The preview reported an error: {failed}
        </p>
      ) : null}
    </div>
  )
}
