import { describe, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { charterFromBrief } from '@atelier/charter'
import { mastra } from '../src/mastra/index.js'

/**
 * The workflow is exercised with the deterministic planner, so this runs with
 * no model and no API key — which is the point of docs/07's rule that a model
 * call never gates a pull request.
 */
describe('componentPass workflow', () => {
  test('runs end to end and reports the files it wrote', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'atelier-wf-'))
    try {
      const charterPath = join(dir, 'charter.json')
      writeFileSync(
        charterPath,
        JSON.stringify(charterFromBrief({ name: 'Test', brand: '#5b5bd6' }), null, 2),
      )

      const workflow = mastra.getWorkflow('componentPass')
      const run = await workflow.createRun()
      const result = await run.start({
        inputData: {
          charterPath,
          brief: 'Button: primary, secondary',
          outDir: join(dir, 'system'),
          packageName: '@test/ui',
          // The rendered checks have their own fixture-driven tests; this one
          // is about the orchestration.
          skipRendered: true,
        },
      })

      expect(result.status).toBe('success')
      const output = (result as { result: { ok: boolean; component?: string; files: string[] } }).result
      expect(output.ok).toBe(true)
      expect(output.component).toBe('button')
      expect(output.files).toContain('src/button/react.tsx')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 120_000)

  test('reports a brief it cannot plan instead of emitting something wrong', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'atelier-wf-'))
    try {
      const charterPath = join(dir, 'charter.json')
      writeFileSync(charterPath, JSON.stringify(charterFromBrief({ name: 'Test' })))

      const run = await mastra.getWorkflow('componentPass').createRun()
      const result = await run.start({
        inputData: {
          charterPath,
          brief: 'a bespoke orbital tone selector',
          outDir: join(dir, 'system'),
          packageName: '@test/ui',
          skipRendered: true,
        },
      })

      const output = (result as { result: { ok: boolean; findings: Array<{ rule: string }> } }).result
      expect(output.ok).toBe(false)
      expect(output.findings[0]!.rule).toBe('plan')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 120_000)
})
