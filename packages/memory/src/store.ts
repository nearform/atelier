/**
 * Reading and writing the project's memory file.
 *
 * A corrupt or unreadable file is never fatal and never silent. Losing the
 * decisions is annoying; refusing to generate a component because a cache
 * file has a stray comma is worse, and quietly starting over without saying
 * so is worse than both — the next recommendation would change for a reason
 * nobody could see.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { ProjectMemorySchema, emptyMemory, type ProjectMemory } from './memory.js'

export type LoadedMemory = {
  memory: ProjectMemory
  /** Set when a file existed but could not be used. Shown, not swallowed. */
  warning?: string
}

export function loadMemory(path: string, system: string): LoadedMemory {
  const full = resolve(path)
  if (!existsSync(full)) return { memory: emptyMemory(system) }

  try {
    const parsed = ProjectMemorySchema.parse(JSON.parse(readFileSync(full, 'utf8')))
    if (parsed.system !== system) {
      return {
        memory: emptyMemory(system),
        warning:
          `${full} holds decisions for "${parsed.system}", not "${system}". ` +
          `Starting fresh rather than applying another system's taste.`,
      }
    }
    return { memory: parsed }
  } catch (error) {
    return {
      memory: emptyMemory(system),
      warning:
        `${full} could not be read (${(error as Error).message.split('\n')[0]}). ` +
        `Starting fresh; the file is left alone so you can look at it.`,
    }
  }
}

export function saveMemory(path: string, memory: ProjectMemory): string {
  const full = resolve(path)
  mkdirSync(dirname(full), { recursive: true })
  writeFileSync(full, `${JSON.stringify(memory, null, 2)}\n`, 'utf8')
  return full
}
