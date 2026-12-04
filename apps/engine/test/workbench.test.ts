/**
 * The write half of the library: editing the charter, and refining a
 * component in place.
 *
 * What is worth testing here is the *refusals*. Every route that writes has a
 * planning twin that does not, and the point of the pair is that the studio
 * can show the consequence before it happens — so the tests assert that the
 * planning route changes nothing on disk, and that the writing route refuses
 * rather than half-applying.
 */
import { afterAll, beforeEach, describe, expect, test } from 'vitest'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { charterFromBrief } from '@atelier/charter'
import { createEngine } from '../src/mastra/index.js'
import { startEngineServer } from '../src/server.js'
import { checkCharterMatches, findCharter } from '../src/charter-file.js'
import { planRefinement } from '../src/refine.js'

const root = mkdtempSync(join(tmpdir(), 'atelier-workbench-'))
const systemDir = join(root, 'system')
const charterPath = join(systemDir, 'charter.json')
const pristine = charterFromBrief({ name: 'Northwind', brand: '#5b5bd6' })

// A component with a recorded direction, and one without — which is the
// shape of every component this project has generated so far.
const component = (name: string, direction?: unknown) => {
  mkdirSync(join(systemDir, 'src', name), { recursive: true })
  writeFileSync(
    join(systemDir, 'src', name, 'meta.json'),
    JSON.stringify({ name, brief: `${name}: primary`, ariaPattern: 'button', direction }),
  )
  writeFileSync(
    join(systemDir, 'src', name, 'tokens.css'),
    `.at-${name} { --at-${name}-radius: var(--at-radius-control); }\n`,
  )
}

mkdirSync(systemDir, { recursive: true })
writeFileSync(join(systemDir, 'package.json'), JSON.stringify({ name: '@test/ui' }))
component('button', {
  id: 'grounded',
  label: 'Grounded',
  rationale: 'test',
  rungs: { radius: 1, padding: 1, weight: 1, duration: 1 },
})
component('switch')

const engine = createEngine(`file:${join(root, 'db', 'atelier.db')}`)
const server = await startEngineServer({
  mastra: engine,
  studioOrigin: 'http://localhost:3000',
  systemDir,
})

beforeEach(() => {
  writeFileSync(charterPath, `${JSON.stringify(pristine, null, 2)}\n`)
})

afterAll(async () => {
  await server.close()
  rmSync(root, { recursive: true, force: true })
})

const json = (path: string, body?: unknown) =>
  fetch(`${server.origin}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

const onDisk = () => JSON.parse(readFileSync(charterPath, 'utf8'))

describe('finding the charter', () => {
  test('inside the package, and it says so', () => {
    expect(findCharter(systemDir, {})).toEqual({ path: charterPath, via: 'system' })
  })

  test('ATELIER_CHARTER wins, and a missing one is not invented', () => {
    const elsewhere = join(root, 'other.json')
    cpSync(charterPath, elsewhere)
    expect(findCharter(systemDir, { ATELIER_CHARTER: elsewhere })?.via).toBe('env')
    expect(findCharter(systemDir, { ATELIER_CHARTER: join(root, 'nope.json') })).toBeNull()
  })

  test('"charter" is not read as a component name', async () => {
    const body = await json('/system/charter').then((r) => r.json())
    expect(body.location.path).toBe(charterPath)
    expect(body.charter.name).toBe('Northwind')
    expect(body.fields.find((f: { key: string }) => f.key === 'spaceBase').value).toBe(4)
  })
})

describe('previewing a charter edit', () => {
  test('reports the three verdicts and writes nothing', async () => {
    const response = await json('/system/charter/preview', { shapeControl: 2 })
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.written).toBe(false)
    expect(body.report.verdict).toBeDefined()
    expect(body.report.components.map((c: { component: string }) => c.component)).toContain(
      'button',
    )
    expect(onDisk().shape.control).toBe(pristine.shape.control)
  })

  test('a refused edit names the field and writes nothing', async () => {
    const response = await json('/system/charter/preview', { spaceBase: 999 })
    expect(response.status).toBe(422)
    expect((await response.json()).problems[0]).toContain('Spacing base')
    expect(onDisk().space.base).toBe(4)
  })

  test('an unknown field is refused rather than ignored', async () => {
    const response = await json('/system/charter/preview', { backgroundColour: 'red' })
    expect(response.status).toBe(422)
  })
})

describe('writing a charter edit', () => {
  test('writes, keeps the previous copy, and reports the impact', async () => {
    const response = await json('/system/charter', { shapeControl: 2, baseSize: 18 })
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.written).toBe(true)
    expect(onDisk().shape.control).toBe(2)
    expect(onDisk().typography.baseSize).toBe(18)
    expect(JSON.parse(readFileSync(body.backup, 'utf8')).shape.control).toBe(
      pristine.shape.control,
    )
    expect(body.applied.sort()).toEqual(['baseSize', 'shapeControl'])
  })

  test('a refusal leaves the file exactly as it was', async () => {
    const before = readFileSync(charterPath, 'utf8')
    await json('/system/charter', { shapeControl: 2, spaceBase: 999 })
    expect(readFileSync(charterPath, 'utf8')).toBe(before)
  })
})

describe('a direction has to record where it sits, not just its name', () => {
  // The studio crashed on this: a component whose meta.json named a direction
  // but recorded no rungs was cast to a Direction, and the arithmetic four
  // calls later produced NaN, which JSON turned into null.
  test('a direction without rungs is not a starting point', async () => {
    component('legacy', { id: 'refined', label: 'Refined', rationale: 'no rungs here' })
    const body = await json('/system/legacy/refine', { notes: 'rounder' }).then((r) => r.json())
    expect(body.plan.from).toBeNull()
    expect(body.plan.to).toBeNull()
    expect(body.plan.note).toContain('not')
    expect(body.plan.note).toContain('ladders')
  })

  test('nor is one with a rung that is not a number', async () => {
    component('broken', {
      id: 'x',
      label: 'X',
      rationale: '',
      rungs: { radius: 1, padding: null, weight: 1, duration: 1 },
    })
    const body = await json('/system/broken/refine', { notes: 'rounder' }).then((r) => r.json())
    expect(body.plan.from).toBeNull()
  })

  test('a plan never reports a rung that is not a number', async () => {
    const body = await json('/system/button/refine', { notes: 'rounder' }).then((r) => r.json())
    for (const axis of ['radius', 'padding', 'weight', 'duration']) {
      expect(Number.isFinite(body.plan.to.rungs[axis]), axis).toBe(true)
    }
  })
})

describe('planning a refinement', () => {
  test('understands the vocabulary and says what it did not', async () => {
    const body = await json('/system/button/refine', {
      notes: 'make it rounder and a bit tighter please',
    }).then((r) => r.json())

    expect(body.plan.understood.map((n: { word: string }) => n.word)).toEqual([
      'rounder',
      'tighter',
    ])
    expect(body.plan.unrecognised).toContain('please')
    expect(body.plan.to.rungs).toEqual({ radius: 2, padding: 0, weight: 1, duration: 1 })
    expect(body.plan.moved).toBe(true)
  })

  test('a component with no recorded direction says so instead of inventing one', async () => {
    const body = await json('/system/switch/refine', { notes: 'rounder' }).then((r) => r.json())
    expect(body.plan.from).toBeNull()
    expect(body.plan.to).toBeNull()
    expect(body.plan.note).toContain('no recorded design direction')
  })

  test('and can be given a direction to start from', async () => {
    const body = await json('/system/switch/refine', {
      notes: 'rounder',
      fromDirectionId: 'quiet',
    }).then((r) => r.json())
    expect(body.plan.from.id).toBe('quiet')
    expect(body.plan.to.rungs.radius).toBe(1)
  })

  test('reports a clamp rather than pretending the note worked', async () => {
    const body = await json('/system/button/refine', {
      notes: 'squarer squarer',
      fromDirectionId: 'quiet',
    }).then((r) => r.json())
    // Quiet is already at radius 0; `squarer` appears once after de-duping.
    expect(body.plan.clamped).toEqual([{ axis: 'radius', delta: -1 }])
    expect(body.plan.moved).toBe(false)
  })

  test('explicit rungs override the notes', () => {
    const plan = planRefinement({
      systemDir,
      component: 'button',
      notes: 'rounder',
      rungs: { radius: 0, padding: 2 },
    })!
    expect(plan.to!.rungs).toEqual({ radius: 0, padding: 2, weight: 1, duration: 1 })
  })

  test('planning never writes', async () => {
    const before = readFileSync(join(systemDir, 'src', 'button', 'meta.json'), 'utf8')
    await json('/system/button/refine', { notes: 'rounder bolder' })
    expect(readFileSync(join(systemDir, 'src', 'button', 'meta.json'), 'utf8')).toBe(before)
  })
})

describe('applying a refinement', () => {
  test('refuses a no-op rather than regenerating for nothing', async () => {
    const body = await json('/system/button/refine', {
      notes: 'nothing it understands',
      apply: true,
    }).then((r) => r.json())
    expect(body.run).toBeUndefined()
    expect(body.refused).toContain('Nothing would change')
  })

  test('refuses when there is no direction to start from', async () => {
    const body = await json('/system/switch/refine', { notes: 'rounder', apply: true }).then(
      (r) => r.json(),
    )
    expect(body.refused).toContain('Choose a direction')
  })

  test('404s a component that is not in the system', async () => {
    expect((await json('/system/nope/refine', { notes: 'rounder' })).status).toBe(404)
  })
})

describe('the charter has to be the one that built the package', () => {
  // src/tokens.css is what the charter compiles to, and compiling is
  // deterministic — so the charter that built a package reproduces it exactly.
  const tokensPath = join(systemDir, 'src', 'tokens.css')

  test('a charter that compiles to the package’s tokens matches', async () => {
    const { compile, emitCss } = await import('@atelier/charter')
    writeFileSync(tokensPath, emitCss(compile(pristine)))
    const body = await json('/system/charter').then((r) => r.json())
    expect(body.check.verdict).toBe('matches')
  })

  test('a charter inside the package that differs is ahead, not foreign', async () => {
    // The package is behind its own charter, which is the normal state of a
    // workbench the moment someone saves an edit. Refusing it would deadlock
    // the one workflow this feature exists for.
    writeFileSync(tokensPath, ':root {\n  --at-font-size-1: 9rem;\n}\n')
    const body = await json('/system/charter').then((r) => r.json())
    expect(body.location.via).toBe('system')
    expect(body.check.verdict).toBe('ahead')
    expect(body.check.reason).toContain('edited since')
    expect(body.check.reason).toContain('First difference')
  })

  test('the same bytes are foreign when the file was found beside the package', () => {
    // Identical content, different provenance — which is the only thing that
    // separates "edited here" from "never built this".
    expect(checkCharterMatches(systemDir, pristine, 'beside').verdict).toBe('foreign')
    expect(checkCharterMatches(systemDir, pristine, 'system').verdict).toBe('ahead')
    expect(checkCharterMatches(systemDir, pristine, 'env').verdict).toBe('ahead')
  })

  test('a charter that cannot compile is never merely ahead', () => {
    // A contrast floor nothing in the palette can reach. "Ahead" means the
    // package can catch up by regenerating; this one can generate nothing.
    const impossible = {
      ...pristine,
      constraints: {
        ...pristine.constraints,
        contrast: { ...pristine.constraints.contrast, normalText: 21 },
      },
    }
    const check = checkCharterMatches(systemDir, impossible, 'system')
    expect(check.verdict).toBe('foreign')
    expect(check.reason).toContain('does not compile')
  })

  test('refining is refused against a foreign charter', async () => {
    const { applyRefinement } = await import('../src/refine.js')
    const result = await applyRefinement({
      systemDir,
      component: 'button',
      notes: 'rounder',
      charterPath,
      charterCheck: { verdict: 'foreign', matches: false, reason: 'Not this package.' },
    })
    expect(result!.run).toBeUndefined()
    expect(result!.refused).toContain('refused')
  })

  // A real pass: plan, emit, typecheck, the deterministic checks and a
  // browser. Slow on purpose — the point is that it is not stopped early.
  test('but it proceeds against one that is merely ahead', { timeout: 120_000 }, async () => {
    const { applyRefinement } = await import('../src/refine.js')
    const result = await applyRefinement({
      systemDir,
      component: 'button',
      notes: 'rounder',
      charterPath,
      charterCheck: { verdict: 'ahead', matches: false, reason: 'Edited since.' },
    })
    expect(result!.refused).toBeUndefined()
    expect(result!.run).toBeDefined()
  })
})

describe('a refinement is a decision the project remembers', () => {
  // The engine prints a memory path at startup and the premise of ADR-0019 is
  // that the system learns what you keep choosing. Threading the path through
  // without recording anything would make both of those untrue: the component
  // pass only *reads* memory, to fill in DESIGN.md.
  const memoryPath = join(root, 'memory.json')

  test(
    'a successful apply appends the decision, with the notes that caused it',
    { timeout: 120_000 },
    async () => {
      const { applyRefinement } = await import('../src/refine.js')
      const { compile, emitCss } = await import('@atelier/charter')
      writeFileSync(join(systemDir, 'src', 'tokens.css'), emitCss(compile(pristine)))

      const result = await applyRefinement({
        systemDir,
        component: 'button',
        notes: 'rounder',
        fromDirectionId: 'quiet',
        charterPath,
        charterCheck: { verdict: 'matches', matches: true },
        memoryPath,
      })

      expect(result!.run?.ok).toBe(true)
      expect(result!.run?.remembered).toBe(memoryPath)

      const memory = JSON.parse(readFileSync(memoryPath, 'utf8')) as {
        system: string
        decisions: Array<{ component: string; rungs: Record<string, number>; notes?: string }>
      }
      expect(memory.system).toBe('@test/ui')
      expect(memory.decisions).toHaveLength(1)
      expect(memory.decisions[0]!.component).toBe('button')
      expect(memory.decisions[0]!.rungs).toEqual({
        radius: 1,
        padding: 0,
        weight: 0,
        duration: 0,
      })
      expect(memory.decisions[0]!.notes).toBe('rounder')
    },
  )

  test('a refusal records nothing', async () => {
    const { applyRefinement } = await import('../src/refine.js')
    const before = readFileSync(memoryPath, 'utf8')
    await applyRefinement({
      systemDir,
      component: 'button',
      notes: 'nothing it understands',
      charterPath,
      charterCheck: { verdict: 'matches', matches: true },
      memoryPath,
    })
    expect(readFileSync(memoryPath, 'utf8')).toBe(before)
  })
})

describe('refining the whole system', () => {
  test('plans every component, sorted into what would happen to each', async () => {
    const body = await json('/system/refine', {
      notes: 'tighter',
      fromDirectionId: 'expressive',
    }).then((r) => r.json())

    // Every component in the system gets its own plan, from the same start.
    expect(body.plan.entries.map((e: { name: string }) => e.name).sort()).toEqual([
      'broken',
      'button',
      'legacy',
      'switch',
    ])
    expect(body.plan.moving.sort()).toEqual(['broken', 'button', 'legacy', 'switch'])
    expect(body.plan.blocked).toEqual([])
  })

  test('without a starting direction, each plans from its own position', async () => {
    const body = await json('/system/refine', { notes: 'rounder' }).then((r) => r.json())
    // Only `button` has a usable recorded direction in this fixture.
    expect(body.plan.moving).toEqual(['button'])
    expect(body.plan.blocked.sort()).toEqual(['broken', 'legacy', 'switch'])
  })

  test('refuses when nothing would move, without staging anything', async () => {
    const body = await json('/system/refine', {
      notes: 'not a word it knows',
      apply: true,
    }).then((r) => r.json())
    expect(body.run).toBeUndefined()
    expect(body.refused).toContain('Nothing would change')
  })

  test('refuses a foreign charter before staging', async () => {
    const { applySystemRefinement } = await import('../src/refine.js')
    const result = await applySystemRefinement({
      systemDir,
      notes: 'tighter',
      fromDirectionId: 'expressive',
      charterPath,
      charterCheck: { verdict: 'foreign', matches: false, reason: 'Not this package.' },
    })
    expect(result.run).toBeUndefined()
    expect(result.refused).toContain('refused')
  })
})

describe('DESIGN.md describes the run that produced it', () => {
  // The pass writes DESIGN.md from memory, and the decision was recorded
  // afterwards — so the document it had just rewritten was always missing the
  // refinement that caused it. Off by exactly one, every time.
  const memoryPath = join(root, 'design-doc-memory.json')

  test('the decision that caused the rewrite is in it', { timeout: 120_000 }, async () => {
    const { applyRefinement } = await import('../src/refine.js')
    const { compile, emitCss } = await import('@atelier/charter')
    writeFileSync(join(systemDir, 'src', 'tokens.css'), emitCss(compile(pristine)))

    const result = await applyRefinement({
      systemDir,
      component: 'button',
      notes: 'bolder',
      fromDirectionId: 'quiet',
      charterPath,
      charterCheck: { verdict: 'matches', matches: true },
      memoryPath,
    })
    expect(result!.run?.ok).toBe(true)

    const doc = readFileSync(join(systemDir, 'DESIGN.md'), 'utf8')
    expect(doc).toContain('## Decisions')
    expect(doc).toMatch(/\|\s*`button`\s*\|/)
  })
})

describe('a refinement is judged against the one it replaces', () => {
  /**
   * The question these tests exist for is "did that help?".
   *
   * Until tier 2 ran on refinements the answer was a shrug: the judge scored
   * a component once, when it was born in the fan-out, and every change after
   * that was unmeasured. The comparison is only possible because the score
   * travels with the component, so what is really under test is that the
   * record is written, read back, and differenced — not that a model can be
   * called.
   *
   * The judge is scripted. A real one would make this suite cost money and
   * fail without a key, and neither has anything to do with the arithmetic.
   */
  const scripted = (scores: { hierarchy: number; clarity: number; craft: number }) => {
    let calls = 0
    return {
      calls: () => calls,
      choice: {
        note: 'Tier 2 is judged by a scripted double.',
        judge: {
          id: 'scripted',
          async judge() {
            calls += 1
            return {
              source: 'judge' as const,
              ...scores,
              score: Math.round(
                ((scores.hierarchy + scores.clarity + scores.craft) / 30) * 100,
              ),
              reason: 'Scripted.',
              findings: [],
            }
          },
        },
      },
    }
  }

  const metaOf = (name: string) =>
    JSON.parse(readFileSync(join(systemDir, 'src', name, 'meta.json'), 'utf8')) as {
      judged?: { source: string; score?: number; at?: string }
    }

  // `switch` has never been refined in this file, so it carries no record —
  // which is the state every component in this project was in until now.
  test(
    'the first one is scored, and says there is nothing to compare it with',
    { timeout: 120_000 },
    async () => {
      const { applyRefinement } = await import('../src/refine.js')
      const { compile, emitCss } = await import('@atelier/charter')
      writeFileSync(join(systemDir, 'src', 'tokens.css'), emitCss(compile(pristine)))

      expect(metaOf('switch').judged).toBeUndefined()

      const judge = scripted({ hierarchy: 6, clarity: 6, craft: 6 })
      const result = await applyRefinement({
        systemDir,
        component: 'switch',
        notes: 'rounder',
        fromDirectionId: 'quiet',
        charterPath,
        charterCheck: { verdict: 'matches', matches: true },
        judge: judge.choice,
      })

      expect(result!.run?.ok).toBe(true)
      expect(judge.calls()).toBe(1)

      // Scored, but not compared: a delta of zero would be a claim nobody made.
      expect(result!.run?.judged.after).toMatchObject({ source: 'judge', score: 60 })
      expect(result!.run?.judged.before).toBeNull()
      expect(result!.run?.judged.movement).toBeNull()

      // On disk, with a date, because that is what the next one reads.
      const judged = metaOf('switch').judged!
      expect(judged.source).toBe('judge')
      expect(judged.score).toBe(60)
      expect(Date.parse(judged.at!)).not.toBeNaN()
    },
  )

  test('the next one is a comparison', { timeout: 120_000 }, async () => {
    const { applyRefinement } = await import('../src/refine.js')
    const judge = scripted({ hierarchy: 8, clarity: 7, craft: 6 })
    const result = await applyRefinement({
      systemDir,
      component: 'switch',
      notes: 'bolder',
      fromDirectionId: 'quiet',
      charterPath,
      charterCheck: { verdict: 'matches', matches: true },
      judge: judge.choice,
    })

    expect(result!.run?.ok).toBe(true)
    const movement = result!.run?.judged.movement
    expect(movement).toMatchObject({ before: 60, after: 70, delta: 10, direction: 'better' })

    // Per axis, because an average hides the axis that got worse.
    expect(movement!.axes).toEqual([
      { axis: 'hierarchy', before: 6, after: 8, delta: 2 },
      { axis: 'clarity', before: 6, after: 7, delta: 1 },
      { axis: 'craft', before: 6, after: 6, delta: 0 },
    ])
  })

  test(
    'a refinement nobody judged drops the old score rather than keeping it',
    { timeout: 120_000 },
    async () => {
      const { applyRefinement } = await import('../src/refine.js')
      const { abstainingJudge } = await import('@atelier/critic')

      const result = await applyRefinement({
        systemDir,
        component: 'switch',
        notes: 'rounder',
        fromDirectionId: 'quiet',
        charterPath,
        charterCheck: { verdict: 'matches', matches: true },
        judge: { judge: abstainingJudge, note: 'No judge is configured.' },
      })

      expect(result!.run?.ok).toBe(true)

      // The 70 belonged to a rendering that no longer exists. Leaving it in
      // place would put a number on a component nobody scored, which is the
      // quiet fiction ADR-0029 is about — so the record is replaced by the
      // abstention, and the comparison declines rather than inventing one.
      expect(metaOf('switch').judged?.source).toBe('abstained')
      expect(result!.run?.judged.before).toMatchObject({ source: 'judge', score: 70 })
      expect(result!.run?.judged.after).toMatchObject({ source: 'abstained' })
      expect(result!.run?.judged.movement).toBeNull()
    },
  )
})
