/**
 * A narrow HTTP surface over the component pass: start, read, resume.
 *
 * ### Why this and not Mastra's own server
 *
 * docs/02 sketched the studio talking to `mastra dev` on :4111 through
 * `@mastra/client-js`. That server is real and still the right thing to run
 * for Mastra Studio's graph view and time-travel replay. It is not what the
 * studio talks to, for one reason: every payload crossing this boundary is one
 * of ours — a `choose-direction`, a `refine-stalled`, a resume action — and
 * going through a generic workflow API means the studio receives
 * `Record<string, unknown>` and hopes. Here both ends parse the same schemas
 * from `@atelier/contracts`, and a payload that does not match is a 400 rather
 * than a card that renders blank.
 *
 * Mastra still owns everything that is hard: the suspension, the snapshot, the
 * storage, the resume. Three endpoints is not a workflow engine.
 */
import { createServer, type Server } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import type { Mastra } from '@mastra/core'
import { buildPreview } from '@atelier/preview'
import { toolingModules } from '@atelier/pipeline'
import { readComponent, readComponentFile, readSystem } from './system.js'
import { decisionFromSuspendPayload, type Decision } from '@atelier/contracts'
import { PassInputSchema } from './mastra/workflows/state.js'
import { SystemInputSchema } from './mastra/workflows/system-pass.js'
import { z } from 'zod'

/**
 * The two passes, by the name they are addressed with.
 *
 * In the path rather than in the body, so reading a run never has to guess
 * which workflow it belongs to — and so an unknown name is a 404 before any
 * input is parsed, rather than a confusing validation error.
 */
const WORKFLOWS = {
  component: { id: 'componentPass' as const, input: PassInputSchema },
  system: { id: 'systemPass' as const, input: SystemInputSchema },
}
type WorkflowName = keyof typeof WORKFLOWS

const ResumeSchema = z.object({
  /** Always a decision's `kind`; the step that raises one shares its name. */
  step: z.enum(['choose-look', 'choose-direction', 'refine-stalled']),
  resumeData: z.record(z.string(), z.unknown()),
})

export type RunView = {
  runId: string
  status: string
  decision?: Decision
  /**
   * The step to resume, when the run is waiting.
   *
   * It is always `decision.kind`: each decision's schema and the step that
   * raises it carry the same name, so the studio never has to map one to the
   * other, and a new decision cannot be added with the two out of step.
   */
  awaiting?: string
  result?: unknown
  /** Set when the run ended without reaching a decision. */
  error?: string
}

type AnyResult = {
  status: string
  suspendPayload?: unknown
  result?: unknown
  error?: unknown
}

function view(runId: string, result: AnyResult): RunView {
  const decision = decisionFromSuspendPayload(result.suspendPayload) ?? undefined
  return {
    runId,
    status: result.status,
    decision,
    awaiting: decision?.kind,
    result: result.result,
    error: result.error ? String(result.error) : undefined,
  }
}

/**
 * Pull the suspend payload out of a run read back from storage.
 *
 * A live result carries `suspendPayload` keyed by step id; a stored run keeps
 * it on the step itself, under `steps`. Two shapes for one thing, so the
 * difference is absorbed here rather than in the studio — which should not
 * know that a run it is looking at came from memory or from disk.
 */
function storedPayload(stored: { steps?: Record<string, { suspendPayload?: unknown }> }): unknown {
  for (const step of Object.values(stored.steps ?? {})) {
    if (step?.suspendPayload !== undefined) return step.suspendPayload
  }
  return undefined
}

export type EngineServerOptions = {
  mastra: Mastra
  port?: number
  /** The only origin allowed to call this. Not `*`. */
  studioOrigin?: string
  /**
   * The generated design system this workspace is building.
   *
   * The studio shows a library view of it and cannot read the disk itself —
   * it is a separate service, and the workspace is the engine's (ADR-0009).
   */
  systemDir?: string
  /** Where previews are written, and the origin they are served from. */
  artefactRoot?: string
  previewOrigin?: string
}

export type EngineServer = {
  server: Server
  port: number
  origin: string
  close(): Promise<void>
}

export async function startEngineServer(opts: EngineServerOptions): Promise<EngineServer> {
  const studioOrigin = opts.studioOrigin ?? 'http://localhost:3000'
  const systemDir = resolve(opts.systemDir ?? 'out/system')
  const artefactRoot = resolve(opts.artefactRoot ?? 'out/runs')
  const previewOrigin = opts.previewOrigin
  const workflowFor = (name: string) =>
    name in WORKFLOWS
      ? {
          ...WORKFLOWS[name as WorkflowName],
          workflow: opts.mastra.getWorkflow(WORKFLOWS[name as WorkflowName].id),
        }
      : null

  const server = createServer((req, res) => {
    const send = (code: number, body: unknown) => {
      res.writeHead(code, {
        'content-type': 'application/json; charset=utf-8',
        // One origin. A studio API that answers `*` is a studio API that
        // answers any page the user happens to have open.
        'access-control-allow-origin': studioOrigin,
        'access-control-allow-headers': 'content-type',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'cache-control': 'no-store',
      })
      res.end(JSON.stringify(body))
    }

    if (req.method === 'OPTIONS') return send(204, {})

    const url = new URL(req.url ?? '/', 'http://engine')
    const path = url.pathname

    const body = async (): Promise<unknown> => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk as Buffer)
      const raw = Buffer.concat(chunks).toString('utf8')
      return raw ? JSON.parse(raw) : {}
    }

    void (async () => {
      try {
        // --- start -----------------------------------------------------
        const started = /^\/runs\/([a-z]+)$/.exec(path)
        if (req.method === 'POST' && started) {
          const target = workflowFor(started[1]!)
          if (!target) return send(404, { error: 'No such pass.' })

          const parsed = target.input.safeParse(await body())
          if (!parsed.success) {
            return send(400, { error: 'Not a valid pass input.', issues: parsed.error.issues })
          }
          const run = await target.workflow.createRun()
          const result = (await run.start({ inputData: parsed.data as never })) as AnyResult
          return send(200, view(run.runId, result))
        }

        // --- read ------------------------------------------------------
        const read = /^\/runs\/([a-z]+)\/([\w-]+)$/.exec(path)
        if (req.method === 'GET' && read) {
          const target = workflowFor(read[1]!)
          if (!target) return send(404, { error: 'No such pass.' })

          const runId = read[2]!
          const stored = (await target.workflow.getWorkflowRunById(runId)) as
            | (AnyResult & { steps?: Record<string, { suspendPayload?: unknown }> })
            | null
          if (!stored) return send(404, { error: 'No such run.' })
          return send(
            200,
            view(runId, { ...stored, suspendPayload: storedPayload(stored) }),
          )
        }

        // --- resume ----------------------------------------------------
        const resume = /^\/runs\/([a-z]+)\/([\w-]+)\/resume$/.exec(path)
        if (req.method === 'POST' && resume) {
          const target = workflowFor(resume[1]!)
          if (!target) return send(404, { error: 'No such pass.' })

          const runId = resume[2]!
          const parsed = ResumeSchema.safeParse(await body())
          if (!parsed.success) {
            return send(400, { error: 'Not a valid resume.', issues: parsed.error.issues })
          }
          // The run may have been started by a process that no longer exists.
          // Recovering it by id is the whole point (ADR-0005).
          const run = await target.workflow.createRun({ runId })
          const result = (await run.resume({
            step: parsed.data.step,
            resumeData: parsed.data.resumeData as never,
          })) as AnyResult
          return send(200, view(runId, result))
        }

        // --- the generated system -------------------------------------
        if (req.method === 'GET' && path === '/system') {
          return send(200, readSystem(systemDir))
        }

        const component = /^\/system\/([a-z0-9-]+)$/.exec(path)
        if (req.method === 'GET' && component) {
          const found = readComponent(systemDir, component[1]!)
          return found
            ? send(200, found)
            : send(404, { error: 'No such component in this system.' })
        }

        const file = /^\/system\/([a-z0-9-]+)\/file$/.exec(path)
        if (req.method === 'GET' && file) {
          const wanted = url.searchParams.get('path')
          if (!wanted) return send(400, { error: 'Which file?' })

          const source = readComponentFile(systemDir, file[1]!, wanted)
          return source
            ? send(200, source)
            : send(404, { error: 'No such file in that component.' })
        }

        // Build a sandboxed preview of a component already written to the
        // package — the library view, as opposed to a candidate mid-pass.
        const preview = /^\/system\/([a-z0-9-]+)\/preview$/.exec(path)
        if (req.method === 'POST' && preview) {
          const name = preview[1]!
          if (!previewOrigin) {
            return send(503, { error: 'This engine serves no previews.' })
          }
          if (!readComponent(systemDir, name)) {
            return send(404, { error: 'No such component in this system.' })
          }

          const tokensPath = join(systemDir, 'src', 'tokens.css')
          const outDir = join(artefactRoot, 'library', name)
          const built = await buildPreview({
            componentDir: join(systemDir, 'src', name),
            componentName: name,
            tokensCss: existsSync(tokensPath) ? readFileSync(tokensPath, 'utf8') : '',
            outDir,
            modulesDir: toolingModules(),
            frameAncestors: [studioOrigin],
          })

          if (built.error) return send(422, { error: built.error })

          const served = relative(artefactRoot, outDir).split(/[\\/]/).join('/')
          return send(200, {
            url: `${previewOrigin.replace(/\/$/, '')}/${served}/index.html`,
          })
        }

        send(404, { error: 'No such endpoint.' })
      } catch (error) {
        send(500, { error: (error as Error).message })
      }
    })()
  })

  await new Promise<void>((done) => server.listen(opts.port ?? 0, '127.0.0.1', done))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 0

  return {
    server,
    port,
    origin: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((done) => server.close(() => done())),
  }
}
