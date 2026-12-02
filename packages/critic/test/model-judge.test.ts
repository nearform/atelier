import { afterAll, describe, expect, test } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  CRITIC_INSTRUCTIONS, createModelJudge, renderPrompt, selectStories,
  type JudgeInput, type JudgeModel, type JudgeModelRequest, type JudgeStory,
} from '../src/index.js'

/**
 * The model path, exercised without a model.
 *
 * Every branch below is a way a real judge goes wrong — malformed output, a
 * score off the scale, a refusal, a hang, nothing to look at — and every one
 * of them has to come back as an **abstention carrying the reason**. Never a
 * zero, never a default, never the last good answer.
 *
 * A fabricated score is worse than no score: the recommendation ranks on it,
 * the studio prints it beside the word "Hierarchy", and nothing downstream can
 * tell it from a judgement.
 */
const dir = mkdtempSync(join(tmpdir(), 'atelier-judge-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** A 1×1 PNG. Enough to be read, encoded and counted. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

mkdirSync(join(dir, 'shots'), { recursive: true })
const shot = (name: string): string => {
  const path = join(dir, 'shots', `${name}.png`)
  writeFileSync(path, PNG)
  return path
}

const story = (
  variant: string,
  state: string,
  scheme: 'light' | 'dark',
  exists = true,
): JudgeStory => ({
  id: `${variant}--${state}`,
  variant,
  state,
  scheme,
  screenshot: exists ? shot(`${variant}-${state}-${scheme}`) : join(dir, 'shots', 'gone.png'),
})

const input = (stories: JudgeStory[]): JudgeInput => ({
  component: 'button',
  ariaPattern: 'button',
  charter: {
    name: 'Northwind',
    density: 'Balanced.',
    qualityFloor: { hierarchy: 7, clarity: 7, craft: 7 },
  },
  stories,
  tokens: [{ name: '--at-button-bg', value: 'var(--at-brand-solid)' }],
})

/** A model that answers however the test says, and records what it was asked. */
function scripted(answer: unknown | (() => Promise<unknown>)) {
  const calls: JudgeModelRequest[] = []
  const model: JudgeModel = {
    id: 'scripted',
    async generate(request) {
      calls.push(request)
      return typeof answer === 'function' ? await (answer as () => Promise<unknown>)() : answer
    },
  }
  return { model, calls }
}

const GOOD = {
  hierarchy: 8,
  clarity: 7,
  craft: 9,
  score: 80,
  reason: 'Reads correctly; the disabled state is under-designed.',
  findings: [],
}

describe('a model answer that fits the rubric', () => {
  test('becomes a scored verdict', async () => {
    const { model } = scripted(GOOD)
    const verdict = await createModelJudge({ model }).judge(
      input([story('primary', 'default', 'light')]),
    )

    expect(verdict.source).toBe('judge')
    if (verdict.source === 'judge') {
      expect(verdict.craft).toBe(9)
      expect(verdict.score).toBe(80)
    }
  })

  test('is sent the rubric as instructions, verbatim', async () => {
    const { model, calls } = scripted(GOOD)
    await createModelJudge({ model }).judge(input([story('primary', 'default', 'light')]))
    expect(calls[0]!.instructions).toBe(CRITIC_INSTRUCTIONS)
  })
})

describe('every way it can go wrong is an abstention', () => {
  const cases: Array<[string, unknown | (() => Promise<unknown>), RegExp]> = [
    ['free text instead of an object', 'I would rather not judge this.', /did not fit the rubric/],
    ['a missing axis', { hierarchy: 8, clarity: 7, score: 70, reason: 'x' }, /did not fit the rubric/],
    ['a score off the scale', { ...GOOD, hierarchy: 97 }, /did not fit the rubric/],
    ['a negative score', { ...GOOD, craft: -1 }, /did not fit the rubric/],
    ['null', null, /did not fit the rubric/],
    [
      'a thrown error',
      () => Promise.reject(new Error('503 upstream unavailable')),
      /did not answer.*503/s,
    ],
  ]

  for (const [name, answer, expected] of cases) {
    test(name, async () => {
      const { model } = scripted(answer)
      const verdict = await createModelJudge({ model }).judge(
        input([story('primary', 'default', 'light')]),
      )

      expect(verdict.source).toBe('abstained')
      expect(verdict.reason).toMatch(expected)
      // The thing that must never happen.
      expect(verdict).not.toHaveProperty('hierarchy')
      expect(verdict).not.toHaveProperty('score')
    })
  }

  test('a score off the scale is refused, not clamped', async () => {
    // Clamping 97 to 10 would turn "this judge has not understood the scale"
    // into "this component is perfect".
    const { model } = scripted({ ...GOOD, hierarchy: 97 })
    const verdict = await createModelJudge({ model }).judge(
      input([story('primary', 'default', 'light')]),
    )
    expect(verdict.source).toBe('abstained')
  })

  test('a judge that hangs abstains rather than holding up the person', async () => {
    const { model } = scripted(() => new Promise(() => {}))
    const verdict = await createModelJudge({ model, timeoutMs: 40 }).judge(
      input([story('primary', 'default', 'light')]),
    )
    expect(verdict.source).toBe('abstained')
    expect(verdict.reason).toMatch(/timed out/)
  })

  test('nothing to look at means the model is never asked', async () => {
    const { model, calls } = scripted(GOOD)
    const verdict = await createModelJudge({ model }).judge(
      input([story('primary', 'default', 'light', false)]),
    )

    expect(calls).toHaveLength(0)
    expect(verdict.source).toBe('abstained')
    expect(verdict.reason).toMatch(/nothing for a judge to look at/)
    // And it still says the floor held.
    expect(verdict.reason).toMatch(/deterministic gate still passed/)
  })
})

describe('what the judge is shown', () => {
  const many: JudgeStory[] = ['primary', 'secondary', 'ghost', 'danger'].flatMap((variant) =>
    ['default', 'hover', 'focus-visible', 'active', 'disabled'].flatMap((state) =>
      (['light', 'dark'] as const).map((scheme) => story(variant, state, scheme)),
    ),
  )

  test('a budget, because forty pictures of a button judges worse', async () => {
    const { model, calls } = scripted(GOOD)
    await createModelJudge({ model, maxImages: 6 }).judge(input(many))
    expect(calls[0]!.images).toHaveLength(6)
  })

  test('resting states first, where hierarchy and clarity actually live', () => {
    const chosen = selectStories(many, 8)
    expect(chosen.every((s) => s.state === 'default')).toBe(true)
    // Both schemes, because a verdict on one is half a verdict.
    expect(new Set(chosen.map((s) => s.scheme))).toEqual(new Set(['light', 'dark']))
  })

  test('the same component twice is shown the same pictures', () => {
    // Otherwise a difference between two runs is the sampler's, and the
    // stability measurement would be measuring the wrong thing.
    const shuffled = [...many].reverse()
    expect(selectStories(many, 8).map((s) => s.id)).toEqual(
      selectStories(shuffled, 8).map((s) => s.id),
    )
  })

  test('is told how many states it is not being shown', async () => {
    const { model, calls } = scripted(GOOD)
    await createModelJudge({ model }).judge(
      input([story('primary', 'default', 'light'), story('primary', 'hover', 'dark', false)]),
    )
    expect(calls[0]!.prompt).toMatch(/could not be captured/)
  })
})

describe('what the judge is not told', () => {
  test('nothing that would tell it the preferred answer', () => {
    // docs/06: a judge that knows the system's preferred answer confirms it,
    // which is an expensive way of producing no signal. The type has no field
    // for these; this checks the prompt built from it has no trace either.
    const prompt = renderPrompt(
      input([story('primary', 'default', 'light')]),
      1,
      0,
    ).toLowerCase()

    for (const leak of ['expressive', 'quiet', 'grounded', 'recommend', 'rationale', 'brief']) {
      expect(prompt, `the prompt mentions "${leak}"`).not.toContain(leak)
    }
  })

  test('but is told the things it cannot see', async () => {
    const { model, calls } = scripted(GOOD)
    await createModelJudge({ model }).judge(input([story('primary', 'default', 'light')]))

    const prompt = calls[0]!.prompt
    expect(prompt).toContain('button')
    expect(prompt).toContain('Northwind')
    // The tokens are the design itself, not a label on it.
    expect(prompt).toContain('--at-button-bg')
    expect(prompt).toContain('quality floor')
  })
})
