/** PROCESS 2 — a cold process. Recover the run from storage and resume it. */
import { mastra } from './mastra.js'

const runId = process.argv[2]
if (!runId) throw new Error('usage: resume.ts <runId>')

const wf = mastra.getWorkflow('componentPass')

// Nothing from process 1 is in memory here. This must come from storage.
const run = await wf.createRun({ runId })

const result = await run.resume({
  step: 'choose-variant',
  resumeData: { action: 'accept' as const, variantId: 'b', notes: 'tighter rows' },
})

console.log('status :', result.status)
console.log('result :', JSON.stringify((result as any).result ?? result, null, 2))
process.exit(0)
