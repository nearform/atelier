/**
 * The Mastra instance.
 *
 * Storage is configured from the first line, deliberately: Mastra defaults to
 * in-memory and only *warns*, and in-memory storage loses workflow snapshots
 * on exit — which silently breaks suspend and resume, the mechanic the whole
 * interaction model rests on (ADR-0005).
 *
 * `createEngine` exists so a second, independent instance can be built over
 * the same database. That is how the durability claim gets tested: instance A
 * starts a run and suspends, instance B — sharing nothing but the file —
 * recovers it by id and resumes it.
 */
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { Mastra } from '@mastra/core'
import { LibSQLStore } from '@mastra/libsql'
import { componentPass } from './workflows/component-pass.js'
import { systemPass } from './workflows/system-pass.js'

export function createEngine(url: string = process.env.ATELIER_DB_URL ?? 'file:./.atelier/atelier.db') {
  // LibSQL will not create the directory for you, and the failure it reports
  // is a bare "unable to open database file".
  if (url.startsWith('file:')) {
    mkdirSync(dirname(url.slice('file:'.length)), { recursive: true })
  }

  return new Mastra({
    workflows: { componentPass, systemPass },
    storage: new LibSQLStore({ id: 'atelier', url }),
  })
}

export const mastra = createEngine()

export { componentPass, systemPass }
