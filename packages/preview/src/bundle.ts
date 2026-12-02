/**
 * Build a component into a self-contained sandbox document.
 *
 * Bundling is **transformation, never execution** (ADR-0007). esbuild reads
 * the generated sources and writes JavaScript; nothing in them runs here. The
 * first time this is run against code that tries to do something at module
 * scope, that distinction is the only thing between "a build step" and
 * "arbitrary code execution on the machine that holds the workspace".
 */
import { build } from 'esbuild'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { BOOTSTRAP, SANDBOX_CSS, previewDocument } from './document.js'

const require_ = createRequire(import.meta.url)

export type BuildPreviewOptions = {
  /** Directory holding the emitted component: react.tsx, *.css, stories. */
  componentDir: string
  componentName: string
  /** Compiled charter tokens. */
  tokensCss: string
  /** Where the servable document goes. */
  outDir: string
  /** Who may frame it. The studio's origin, and nothing else. */
  frameAncestors?: string[]
  /** Which story to render first. */
  initialStory?: string
  /**
   * A `node_modules` that can resolve the component's imports.
   *
   * The generated sources import `@ui-sdk/react`, and they are being built
   * from a durable artefact directory rather than from the staging directory
   * that had a symlink. Without this the bundle fails on an import that is
   * perfectly correct in the package it will ship in.
   */
  modulesDir?: string
}

export type BuildPreviewResult = {
  dir: string
  /** Story ids the document knows how to render. */
  stories: string[]
  /** Set when the component could not be built. A finding, never a throw. */
  error?: string
}

const DEFAULT_FRAME_ANCESTORS = ["'self'", 'http://localhost:3000']

export async function buildPreview(
  opts: BuildPreviewOptions,
): Promise<BuildPreviewResult> {
  const outDir = resolve(opts.outDir)
  mkdirSync(outDir, { recursive: true })

  const entry = `
    import { createElement, Fragment } from 'react'
    import { createRoot } from 'react-dom/client'
    import { stories } from ${JSON.stringify(
      resolve(opts.componentDir, `${opts.componentName}.stories.js`),
    )}

    const mount = document.getElementById('mount')
    let root = null

    const mountInto = (node) => {
      if (root) root.unmount()
      mount.innerHTML = ''
      root = createRoot(mount)
      root.render(node)
    }

    window.__storyIds = stories.map((s) => s.id)

    window.__render = (id) => {
      const story = stories.find((s) => s.id === id)
      if (story) mountInto(story.render())
    }

    // The default view. A choice card shows the component's variants at rest,
    // not one story — the point of looking is to compare the whole thing.
    window.__renderAll = () => {
      const resting = stories.filter((s) => !s.pseudo && s.state === 'default')
      const shown = resting.length ? resting : stories.slice(0, 1)
      mountInto(
        createElement(
          Fragment,
          null,
          shown.map((s, i) => createElement('div', { key: i }, s.render())),
        ),
      )
    }

    const initial = ${JSON.stringify(opts.initialStory ?? '')}
    if (initial) window.__render(initial)
    else window.__renderAll()
  `

  let stories: string[] = []
  try {
    const result = await build({
      stdin: {
        contents: entry,
        resolveDir: opts.componentDir,
        loader: 'tsx',
        sourcefile: 'atelier-preview.tsx',
      },
      bundle: true,
      format: 'iife',
      jsx: 'automatic',
      write: false,
      outdir: 'atelier-out',
      platform: 'browser',
      nodePaths: [
        ...(opts.modulesDir ? [opts.modulesDir] : []),
        resolve(require_.resolve('react/package.json'), '../..'),
      ],
      define: { 'process.env.NODE_ENV': '"production"' },
      logLevel: 'silent',
    })

    const files = result.outputFiles ?? []
    writeFileSync(
      join(outDir, 'bundle.js'),
      files.find((f) => f.path.endsWith('.js'))?.text ?? '',
      'utf8',
    )
    writeFileSync(
      join(outDir, 'component.css'),
      files.find((f) => f.path.endsWith('.css'))?.text ?? '',
      'utf8',
    )
  } catch (error) {
    // A build failure is reported, not thrown: the caller is showing someone
    // three options and one failing to build is information, not a crash.
    writeFileSync(join(outDir, 'bundle.js'), '', 'utf8')
    writeFileSync(join(outDir, 'component.css'), '', 'utf8')
    return {
      dir: outDir,
      stories,
      error: (error as Error).message.split('\n')[0],
    }
  }

  writeFileSync(join(outDir, 'tokens.css'), opts.tokensCss, 'utf8')
  writeFileSync(join(outDir, 'sandbox.css'), SANDBOX_CSS, 'utf8')
  writeFileSync(join(outDir, 'bootstrap.js'), BOOTSTRAP, 'utf8')
  writeFileSync(
    join(outDir, 'index.html'),
    previewDocument({
      title: opts.componentName,
      frameAncestors: opts.frameAncestors ?? DEFAULT_FRAME_ANCESTORS,
    }),
    'utf8',
  )

  return { dir: outDir, stories }
}
