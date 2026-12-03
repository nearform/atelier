/**
 * M4's exit criterion, measured.
 *
 *   pnpm --filter @atelier/engine exec tsx scripts/measure-memory.mts
 *
 *   "Build ten components for one charter and measure it — are later
 *    components accepted with fewer rounds than earlier ones? If not, the
 *    memory design is wrong and that is the thing to fix."
 *
 * ## What this is, and what it is not
 *
 * It is **a scripted user, not a human study.** The person below has one
 * fixed taste and reads the cards the way the studio shows them — by their
 * rationale text, not by anything the UI does not display. What it measures
 * is whether the mechanism can converge on a taste at all, and how fast.
 * Whether a real person's taste transfers across components this way is
 * untested and needs real users.
 *
 * The one thing that makes it a measurement rather than a tautology: the
 * taste this person wants — **full-round corners with snug density and body
 * weight** — is not one of the catalogue's three directions. Quiet is square
 * and snug, Grounded is softened and standard, Expressive is full-round and
 * roomy. Nobody can be given what this person wants by a fixed catalogue,
 * however many times they ask. They can only be given it by a system that
 * remembers.
 */
// Side effect: loads apps/engine/.env before anything reads process.env.
import '../src/env.js'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { charterFromBrief } from '@atelier/charter'
import { ChooseDirectionSuspendSchema } from '@atelier/contracts'
import { loadMemory, recallPreference } from '@atelier/memory'
import { createEngine } from '../src/mastra/index.js'

const dir = mkdtempSync(join(tmpdir(), 'atelier-measure-'))

const charterPath = join(dir, 'charter.json')
writeFileSync(
  charterPath,
  JSON.stringify(charterFromBrief({ name: 'Northwind', brand: '#5b5bd6' }), null, 2),
)

const engine = createEngine(`file:${join(dir, 'db', 'atelier.db')}`)

/** What the person is after, as it appears on a card. */
const WANTED = 'full-round corners, snug density, body weight'
/** What they type when it is not on offer. Words the planner acts on. */
const NOTES = 'rounder, tighter, lighter'

const BRIEFS = [
  'Button: primary, secondary',
  'Switch',
  'Checkbox',
  'Input',
  'Tabs',
  'RadioGroup',
  'Slider',
  'Dialog',
  'Button: primary, ghost',
  'Input',
]

type RunResult = {
  status: string
  suspendPayload?: Record<string, unknown>
  result?: { ok: boolean; direction?: string; rounds: number; outcome: string }
}

/**
 * One component, driven by the scripted person.
 *
 * Returns the number of decision rounds it took them to accept, or null if
 * the loop stalled before they got what they wanted.
 */
async function design(
  brief: string,
  index: number,
  memoryPath?: string,
): Promise<number | null> {
  const run = await engine.getWorkflow('componentPass').createRun()
  let state = (await run.start({
    inputData: {
      charterPath,
      brief,
      outDir: join(dir, memoryPath ? 'with' : 'without', `c${index}`, 'system'),
      packageName: '@test/ui',
      artefactRoot: join(dir, memoryPath ? 'with' : 'without', `c${index}`, 'artefacts'),
      skipRendered: true,
      maxRounds: 6,
      studioOrigin: 'http://localhost:3000',
      system: 'Northwind',
      memoryPath,
    },
  })) as never as RunResult

  for (let guard = 0; guard < 8; guard += 1) {
    const raw = state.suspendPayload?.['choose-direction']
    if (!raw) return null

    const payload = ChooseDirectionSuspendSchema.parse(raw)
    // Reads the card, exactly as the studio renders it.
    const wanted = payload.directions.find((d) => d.rationale.includes(WANTED))

    if (wanted) {
      const done = (await run.resume({
        step: 'choose-direction',
        resumeData: { action: 'accept', directionId: wanted.id },
      })) as never as RunResult
      return done.result?.ok ? payload.round : null
    }

    state = (await run.resume({
      step: 'choose-direction',
      resumeData: { action: 'revise-all', notes: NOTES },
    })) as never as RunResult
  }
  return null
}


const memoryPath = join(dir, 'memory.json')
const total = (rounds: Array<number | null>) =>
  rounds.reduce((sum: number, n) => sum + (n ?? 0), 0)

const without: Array<number | null> = []
for (const [index, brief] of BRIEFS.entries()) without.push(await design(brief, index))

const remembered: Array<number | null> = []
for (const [index, brief] of BRIEFS.entries()) {
  remembered.push(await design(brief, index, memoryPath))
}

const show = (rounds: Array<number | null>) =>
  rounds.map((n) => (n === null ? 'x' : String(n))).join(' ')

console.log(`\nten components, one scripted person, one fixed taste`)
console.log(`  without memory : ${show(without)}  (${total(without)} rounds)`)
console.log(`  with memory    : ${show(remembered)}  (${total(remembered)} rounds)`)

const loaded = loadMemory(memoryPath, 'Northwind')
const preference = recallPreference(loaded.memory)
console.log(
  `\n  learned: ${JSON.stringify(preference?.rungs)} from ` +
    `${preference?.samples ?? 0} decision(s); settled on ` +
    `${preference?.settled.join(', ') || 'nothing'}`,
)
console.log(`  memory file: ${memoryPath}\n`)

rmSync(dir, { recursive: true, force: true })
