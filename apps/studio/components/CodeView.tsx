'use client'

import { useState } from 'react'
import type { SourceFile } from '@/lib/system'

/**
 * Generated source, with line numbers and a way to take it away.
 *
 * No syntax highlighting. A highlighter is a dependency, a bundle and a set
 * of language grammars to keep current, and the thing someone actually does
 * on this screen is read a short generated file and copy it.
 */
export function CodeView({ file }: { file: SourceFile }) {
  const [copied, setCopied] = useState(false)
  const lines = file.contents.replace(/\n$/, '').split('\n')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(file.contents)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* a browser that refuses the clipboard is not an error worth showing */
    }
  }

  return (
    <div className="source">
      <div className="source-bar">
        <code>{file.path}</code>
        <span className="faint">{file.language}</span>
        <span className="faint">
          {lines.length} lines · {(file.bytes / 1024).toFixed(1)}kB
        </span>
        <span className="spacer" />
        <button onClick={() => void copy()}>{copied ? 'Copied' : 'Copy'}</button>
      </div>
      <pre>
        <code>
          {lines.map((line, index) => (
            <span className="line" key={index}>
              <span className="ln">{index + 1}</span>
              {line || ' '}
              {'\n'}
            </span>
          ))}
        </code>
      </pre>
    </div>
  )
}
