/**
 * The component pass as a Mastra workflow.
 *
 * The phases are the same code the CLI runs — `@atelier/pipeline` owns the
 * work, and this file owns the orchestration. That split is what lets the
 * human-in-the-loop step be added in M3 without touching any of the generation
 * or checking logic.
 *
 * Verified against @mastra/core 1.86.0 in M0: a suspending step, snapshot
 * persistence, and resume from a cold process.
 */
import { createStep, createWorkflow } from '@mastra/core/workflows'
import { z } from 'zod'
import { runComponentPass } from '@atelier/pipeline'

const FindingSchema = z.object({
  rule: z.string(),
  severity: z.number().int().min(0).max(3),
  message: z.string(),
  fix: z.string(),
  file: z.string().optional(),
  line: z.number().optional(),
})

const PassInput = z.object({
  charterPath: z.string(),
  brief: z.string(),
  outDir: z.string(),
  packageName: z.string(),
  skipRendered: z.boolean().default(false),
})

const PassOutput = z.object({
  ok: z.boolean(),
  component: z.string().optional(),
  files: z.array(z.string()),
  findings: z.array(FindingSchema),
})

/**
 * One step for now. M2 is the pass without the human step; M3 splits this into
 * plan → fan-out → check → judge → **suspend** → refine, with the decision
 * point reading `suspendPayload` exactly as the M0 probe did.
 */
const generateAndCheck = createStep({
  id: 'generate-and-check',
  inputSchema: PassInput,
  outputSchema: PassOutput,
  execute: async ({ inputData, writer }) => {
    const result = await runComponentPass({
      ...inputData,
      log: (line) => {
        // Progress goes to the run's stream, so a UI can follow the pass
        // without the pipeline knowing a UI exists.
        void writer?.write?.({ type: 'progress', payload: { line } })
      },
    })

    return {
      ok: result.ok,
      component: result.plan?.name,
      files: result.written,
      findings: result.findings.map((f) => ({
        rule: f.rule,
        severity: f.severity,
        message: f.message,
        fix: f.fix,
        file: f.file,
        line: f.line,
      })),
    }
  },
})

export const componentPass = createWorkflow({
  id: 'component-pass',
  inputSchema: PassInput,
  outputSchema: PassOutput,
})
  .then(generateAndCheck)
  .commit()
