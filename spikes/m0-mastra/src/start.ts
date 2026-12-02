/** PROCESS 1 — start the pass, hit the decision point, exit. */
import { mastra } from './mastra.js'

const wf = mastra.getWorkflow('componentPass')
const run = await wf.createRun()
const result = await run.start({ inputData: { brief: 'Combobox' } })

console.log('runId        :', run.runId)
console.log('status       :', result.status)
if (result.status === 'suspended') {
  console.log('suspended at :', JSON.stringify(result.suspended))
  console.log('payload      :', JSON.stringify((result as any).suspendPayload, null, 2))
}
process.exit(0)
