/**
 * The component pass as a Mastra workflow.
 *
 *   fan out  →  choose  ⟲  refine (capped)  →  stall?  →  write
 *
 * `@atelier/pipeline` owns the work; this file owns the orchestration and the
 * places it stops to ask a person something. That split is why adding the
 * human step in M3 changed no generation or checking code.
 *
 * Verified against @mastra/core 1.86.0 in M0: a suspending step, snapshot
 * persistence, and resume from a cold process.
 */
import { createStep, createWorkflow } from '@mastra/core/workflows'
import { join } from 'node:path'
import { z } from 'zod'
import {
  ChooseDirectionResumeSchema, ChooseDirectionSuspendSchema,
  RefineStalledResumeSchema, RefineStalledSuspendSchema,
} from '@atelier/contracts'
import {
  UNDERSTOOD_NOTES, applyNudges, interpretNotes, type Direction,
} from '@atelier/forge-kit'
import { runComponentPass, runFanOut, type FanOutResult } from '@atelier/pipeline'
import { loadMemory, remember, saveMemory } from '@atelier/memory'
import { judgeFromEnv } from '../../judge.js'
import {
  PassInputSchema, PassOutputSchema, PassStateSchema, type PassState, type Rungs,
} from './state.js'

const describe = (rungs: Rungs): string => {
  const radius = ['square', 'softened', 'rounded', 'full-round'][rungs.radius] ?? 'rounded'
  const padding = ['snug', 'standard', 'roomy'][rungs.padding] ?? 'standard'
  const weight = ['body', 'emphasis', 'heading'][rungs.weight] ?? 'emphasis'
  const motion = ['instant', 'fast', 'normal', 'slow'][rungs.duration] ?? 'fast'
  return `${radius} corners, ${padding} density, ${weight} weight, ${motion} motion.`
}

/**
 * The preview configuration, or nothing.
 *
 * Nothing is the right answer for the CLI and for tests: building three
 * sandboxed documents to show in a terminal is work for no one.
 */
function previewFor(input: {
  previewOrigin?: string
  studioOrigin: string
  artefactRoot: string
}): { origin: string; root: string; frameAncestors: string[] } | undefined {
  if (!input.previewOrigin) return undefined
  return {
    origin: input.previewOrigin,
    root: input.artefactRoot,
    // The studio, and nothing else. Not `'self'` as well: a preview that can
    // frame another preview is a hole with no purpose.
    frameAncestors: [input.studioOrigin],
  }
}

/** Turn a fan-out result into the state the loop carries and the studio reads. */
function stateFromFanOut(
  base: Omit<PassState, 'payload' | 'rungsById' | 'labelsById' | 'done' | 'stalled' | 'failed' | 'diagnosis'>,
  result: FanOutResult,
): PassState {
  if (!result.ok || !result.recommendation) {
    return {
      ...base,
      payload: {
        kind: 'choose-direction',
        component: result.component ?? '',
        brief: base.brief,
        round: base.round,
        maxRounds: base.maxRounds,
        directions: [],
        dropped: result.dropped.map((d) => ({
          id: d.id,
          label: d.label,
          reason: d.reason,
          blocking: d.blocking,
        })),
        recommendation: { directionId: '', reason: '', basis: 'deterministic' },
        understoodNotes: UNDERSTOOD_NOTES,
      },
      rungsById: {},
      labelsById: {},
      done: true,
      stalled: false,
      failed: true,
      failure: result.reason ?? 'The fan-out produced nothing that cleared the gate.',
      diagnosis: result.dropped.flatMap((d) => d.blocking),
    }
  }

  return {
    ...base,
    payload: {
      kind: 'choose-direction',
      component: result.component!,
      brief: base.brief,
      round: base.round,
      maxRounds: base.maxRounds,
      directions: result.surviving.map((c) => ({
        id: c.directionId,
        label: c.label,
        rationale: c.rationale,
        previewUrl: c.previewUrl,
        verdict: c.verdict,
        advisories: c.advisories,
      })),
      dropped: result.dropped.map((d) => ({
        id: d.id,
        label: d.label,
        reason: d.reason,
        blocking: d.blocking,
      })),
      recommendation: result.recommendation,
      note: result.distinctness?.note,
      understoodNotes: UNDERSTOOD_NOTES,
    },
    // Taken from the fan-out, which knows what it actually planned. Looking
    // them up by id against a fixed map is how a project ends up remembering
    // a decision nobody made.
    rungsById: Object.fromEntries(
      result.surviving.map((c) => [c.directionId, c.rungs]),
    ),
    labelsById: Object.fromEntries(
      result.surviving.map((c) => [c.directionId, { label: c.label, rationale: c.rationale }]),
    ),
    done: false,
    stalled: false,
    failed: false,
    diagnosis: [],
  }
}

function directionsFor(rungsById: Record<string, Rungs>, labels: Record<string, { label: string; rationale: string }>): Direction[] {
  return Object.entries(rungsById).map(([id, rungs]) => ({
    id,
    label: labels[id]?.label ?? id,
    rationale: describe(rungs),
    rungs,
  }))
}

/** Round one: three directions, the full gate, a recommendation. */
const fanOut = createStep({
  id: 'fan-out',
  inputSchema: PassInputSchema,
  outputSchema: PassStateSchema,
  execute: async ({ inputData, writer, runId }) => {
    // One place decides whether tier 2 happens, and it says which either way.
    const { judge, note } = judgeFromEnv(process.env, {
      runId,
      workflow: 'componentPass',
      step: 'judge/round-1',
    })
    void writer?.write?.({ type: 'progress', payload: { line: `judge     ${note}` } })

    const result = await runFanOut({
      ...inputData,
      artefactRoot: join(inputData.artefactRoot, 'round-1'),
      preview: previewFor(inputData),
      judge,
      memory: inputData.memoryPath
        ? { path: inputData.memoryPath, system: inputData.system }
        : undefined,
      log: (line) => void writer?.write?.({ type: 'progress', payload: { line } }),
    })

    return stateFromFanOut(
      {
        ...inputData,
        round: 1,
        attempts: [],
        chosenId: undefined,
        notes: undefined,
        failure: undefined,
      },
      result,
    )
  },
})

/**
 * The decision point, and the refinement that follows a "revise".
 *
 * Each execution either asks (suspends) or answers (processes `resumeData`).
 * The expensive part — a fresh fan-out — happens on the answering side, so the
 * asking side is always instant for someone coming back to a waiting run.
 */
const decide = createStep({
  id: 'choose-direction',
  inputSchema: PassStateSchema,
  outputSchema: PassStateSchema,
  suspendSchema: ChooseDirectionSuspendSchema,
  resumeSchema: ChooseDirectionResumeSchema,
  execute: async ({ inputData, resumeData, suspend, writer, runId }) => {
    // Nothing survived the gate, or the loop is over. Do not ask a question
    // with no answers in it.
    if (inputData.done || inputData.failed) return inputData

    if (!resumeData) return await suspend(inputData.payload)

    const chosenId = resumeData.directionId ?? inputData.payload.recommendation.directionId
    const notes = resumeData.notes ?? ''
    const nudges = interpretNotes(notes)

    if (resumeData.action === 'accept') {
      return { ...inputData, done: true, chosenId, notes: undefined }
    }

    if (resumeData.action === 'accept-with-notes') {
      // Accept this one, nudged — not another round of three. If the notes
      // meant nothing to this planner, that is said rather than swallowed.
      const current = inputData.rungsById[chosenId]
      if (!current) return { ...inputData, done: true, chosenId, notes: undefined }
      const moved = applyNudges(current, nudges)
      // The score was for the component as it was shown. Nudging it makes
      // that score describe something that no longer exists, so it is
      // withdrawn here rather than carried along to be recorded on disk by
      // the write step. The write step then judges the real thing.
      const payload = moved.moved
        ? {
            ...inputData.payload,
            directions: inputData.payload.directions.map((direction) =>
              direction.id === chosenId
                ? {
                    ...direction,
                    verdict: {
                      source: 'abstained' as const,
                      reason:
                        'Judged, then nudged. The score was for the component as it was ' +
                        'shown, and these notes changed it, so it no longer applies.',
                      findings: [],
                    },
                  }
                : direction,
            ),
          }
        : inputData.payload
      return {
        ...inputData,
        payload,
        done: true,
        chosenId,
        notes,
        rungsById: { ...inputData.rungsById, [chosenId]: moved.rungs },
        attempts: [
          ...inputData.attempts,
          {
            round: inputData.round,
            directionId: chosenId,
            notes,
            understood: nudges.length > 0 && moved.moved,
            outcome: moved.moved
              ? `Accepted ${chosenId}, nudged: ${describe(moved.rungs)}`
              : nudges.length === 0
                ? 'Accepted as shown; none of the notes were words this planner acts on.'
                : 'Accepted as shown; the notes asked for moves already at their limit.',
          },
        ],
      }
    }

    // --- revise-all ------------------------------------------------------
    const attempt = {
      round: inputData.round,
      directionId: chosenId,
      notes,
      understood: nudges.length > 0,
      outcome: '',
    }

    // Nothing to act on. Re-running the fan-out would produce the same three
    // options and charge a round for it.
    if (nudges.length === 0) {
      return {
        ...inputData,
        done: true,
        stalled: true,
        attempts: [
          ...inputData.attempts,
          {
            ...attempt,
            outcome:
              'No word in the notes is one this planner acts on, so another ' +
              'round would produce the same three options.',
          },
        ],
      }
    }

    const nudgedById: Record<string, Rungs> = {}
    let anyMoved = false
    const clamped = new Set<string>()
    for (const [id, rungs] of Object.entries(inputData.rungsById)) {
      const moved = applyNudges(rungs, nudges)
      nudgedById[id] = moved.rungs
      if (moved.moved) anyMoved = true
      for (const c of moved.clamped) clamped.add(c.axis)
    }

    if (!anyMoved) {
      return {
        ...inputData,
        done: true,
        stalled: true,
        attempts: [
          ...inputData.attempts,
          {
            ...attempt,
            outcome:
              `Every option is already at the end of the ${[...clamped].join(' and ')} ` +
              `scale — there is no further to go in that direction.`,
          },
        ],
      }
    }

    if (inputData.round >= inputData.maxRounds) {
      return {
        ...inputData,
        done: true,
        stalled: true,
        attempts: [
          ...inputData.attempts,
          { ...attempt, outcome: `Round ${inputData.round} of ${inputData.maxRounds}: the cap.` },
        ],
      }
    }

    const round = inputData.round + 1
    const result = await runFanOut({
      charterPath: inputData.charterPath,
      brief: inputData.brief,
      outDir: inputData.outDir,
      packageName: inputData.packageName,
      skipRendered: inputData.skipRendered,
      artefactRoot: join(inputData.artefactRoot, `round-${round}`),
      preview: previewFor(inputData),
      judge: judgeFromEnv(process.env, {
        runId,
        workflow: 'componentPass',
        step: `judge/round-${round}`,
      }).judge,
      directions: directionsFor(nudgedById, inputData.labelsById),
      log: (line) => void writer?.write?.({ type: 'progress', payload: { line } }),
    })

    return stateFromFanOut(
      {
        ...inputData,
        round,
        attempts: [
          ...inputData.attempts,
          {
            ...attempt,
            outcome: `Re-planned ${Object.keys(nudgedById).length} direction(s): ${nudges
              .map((n) => n.word)
              .join(', ')}.`,
          },
        ],
        chosenId: undefined,
        notes: undefined,
        failure: undefined,
      },
      result,
    )
  },
})

/**
 * A stall is a suspension, not an error (ADR-0011).
 *
 * The user sees what was tried and what blocked it, and can take the best
 * attempt anyway or walk away. Three scored attempts and a diagnosis are
 * usually more useful than a fourth round would have been.
 */
const resolveStall = createStep({
  id: 'refine-stalled',
  inputSchema: PassStateSchema,
  outputSchema: PassStateSchema,
  suspendSchema: RefineStalledSuspendSchema,
  resumeSchema: RefineStalledResumeSchema,
  execute: async ({ inputData, resumeData, suspend }) => {
    if (!inputData.stalled) return inputData

    if (!resumeData) {
      return await suspend({
        kind: 'refine-stalled',
        component: inputData.payload.component,
        round: inputData.round,
        maxRounds: inputData.maxRounds,
        attempts: inputData.attempts,
        diagnosis: inputData.diagnosis,
      })
    }

    if (resumeData.action === 'abandon') {
      return { ...inputData, chosenId: undefined, failed: true, failure: 'Abandoned.' }
    }

    return {
      ...inputData,
      chosenId:
        resumeData.directionId ??
        inputData.payload.recommendation.directionId,
    }
  },
})

/**
 * Write the chosen direction — by re-running the whole pass against it.
 *
 * Not by keeping a temp directory alive across the suspension. The pause may
 * last until tomorrow, planning is pure, and re-running means nothing is
 * written that has not *just* cleared every gate, rendered checks included.
 */
const write = createStep({
  id: 'write',
  inputSchema: PassStateSchema,
  outputSchema: PassOutputSchema,
  execute: async ({ inputData, writer, runId }) => {
    if (inputData.failed || !inputData.chosenId) {
      return {
        ok: false,
        component: inputData.payload.component || undefined,
        rounds: inputData.round,
        files: [],
        findings: inputData.diagnosis,
        outcome: inputData.failure ?? 'No direction was chosen, so nothing was written.',
      }
    }

    const rungs = inputData.rungsById[inputData.chosenId]
    const labels = inputData.labelsById[inputData.chosenId]
    const direction: Direction | undefined = rungs
      ? {
          id: inputData.chosenId,
          label: labels?.label ?? inputData.chosenId,
          rationale: describe(rungs),
          rungs,
        }
      : undefined

    const rejected = Object.entries(inputData.rungsById)
      .filter(([id]) => id !== inputData.chosenId)
      .map(([id, rungs]) => ({ id, rungs }))

    // What is written is judged, and judged against what it actually is.
    //
    // Usually that costs nothing: the fan-out judged this exact direction a
    // few minutes ago, planning is pure, so the files about to be written are
    // the files it looked at. A second call would buy the same answer twice.
    // The exception is the one case where the component changed after it was
    // scored — accepted with notes — and there the score was withdrawn, so
    // tier 2 runs again on the thing that is really being written.
    const carried = inputData.payload.directions.find(
      (direction) => direction.id === inputData.chosenId,
    )?.verdict
    const tier2 =
      carried?.source === 'judge'
        ? { verdict: carried }
        : {
            judge: judgeFromEnv(process.env, {
              runId,
              workflow: 'componentPass',
              step: 'judge/write',
            }).judge,
          }

    const result = await runComponentPass({
      tier2,
      charterPath: inputData.charterPath,
      brief: inputData.brief,
      outDir: inputData.outDir,
      packageName: inputData.packageName,
      skipRendered: inputData.skipRendered,
      direction,
      memory: inputData.memoryPath
        ? { path: inputData.memoryPath, system: inputData.system }
        : undefined,
      log: (line) => void writer?.write?.({ type: 'progress', payload: { line } }),
    })

    // Recorded only on success. A component that did not clear the gate is
    // not a decision about taste, and remembering it would teach the project
    // a preference nobody ever got to see.
    if (result.ok && inputData.memoryPath && rungs) {
      const loaded = loadMemory(inputData.memoryPath, inputData.system)
      saveMemory(
        inputData.memoryPath,
        remember(loaded.memory, {
          component: result.plan?.name ?? inputData.payload.component,
          chosen: inputData.chosenId,
          rungs,
          rejected,
          rounds: inputData.round,
          notes: inputData.notes,
        }),
      )
    }

    return {
      ok: result.ok,
      component: result.plan?.name,
      direction: inputData.chosenId,
      rounds: inputData.round,
      files: result.written,
      findings: result.findings.map((f) => ({
        rule: f.rule,
        severity: f.severity,
        message: f.message,
        fix: f.fix,
        file: f.file,
        line: f.line,
        column: f.column,
      })),
      outcome: result.ok
        ? `Wrote ${result.plan?.displayName} in the ${inputData.chosenId} direction ` +
          `after ${inputData.round} round(s).`
        : 'The chosen direction did not clear the gate on the final run; nothing was written.',
    }
  },
})

export const componentPass = createWorkflow({
  id: 'component-pass',
  inputSchema: PassInputSchema,
  outputSchema: PassOutputSchema,
})
  .then(fanOut)
  .dountil(decide, async ({ inputData }) => inputData.done)
  .then(resolveStall)
  .then(write)
  .commit()

export { PassInputSchema, PassOutputSchema }
export const _internals = { describe, stateFromFanOut }
