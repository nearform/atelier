/**
 * The Mastra instance.
 *
 * Storage is configured from the first line, deliberately: Mastra defaults to
 * in-memory and only *warns*, and in-memory storage loses workflow snapshots
 * on exit — which silently breaks suspend and resume, the mechanic the whole
 * interaction model rests on (ADR-0005).
 */
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { Mastra } from '@mastra/core'
import { LibSQLStore } from '@mastra/libsql'
import { componentPass } from './workflows/component-pass.js'

const url = process.env.ATELIER_DB_URL ?? 'file:./.atelier/atelier.db'

// LibSQL will not create the directory for you, and the failure it reports is
// a bare "unable to open database file".
if (url.startsWith('file:')) {
  mkdirSync(dirname(url.slice('file:'.length)), { recursive: true })
}

export const mastra = new Mastra({
  workflows: { componentPass },
  storage: new LibSQLStore({ id: 'atelier', url }),
})

export { componentPass }
