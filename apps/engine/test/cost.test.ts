/**
 * The ledger, tested by reading it back.
 *
 * Three of these would pass against a ledger that recorded nothing useful —
 * the pricing and arithmetic ones. The ones that earn their place put a call
 * through the real adapter and then *query* for what it cost, because the
 * repeated lesson in this repository is that a value which is written and
 * never read proves nothing (ADR-0023, 0025, 0027).
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Agent } from '@mastra/core/agent'
import { costOf, openLedger, ratesFor, readUsage, type Ledger, type StepTotal } from '../src/cost/index.js'
import { summarise } from '../src/cost/summary.js'
import { recorderFor, resetSharedLedger } from '../src/cost/recorder.js'
import { judgeModelFromAgent } from '../src/mastra/agents/critic.js'

/** The exact shape a live `agent.generate` returned on 2026-12-03. */
const LIVE_USAGE = {
  inputTokens: 838,
  outputTokens: 73,
  totalTokens: 911,
  reasoningTokens: 69,
  cachedInputTokens: 0,
  cacheCreationInputTokens: 0,
  raw: {
    inputTokens: { total: 838, noCache: 838, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 73, text: 4, reasoning: 69 },
  },
}

describe('the rate card', () => {
  it('strips the provider prefix Mastra puts on a model id', () => {
    expect(ratesFor('anthropic/claude-opus-5-5')).toEqual(ratesFor('claude-opus-5-5'))
    expect(ratesFor('claude-opus-5-5')?.in).toBe(4.0)
  })

  it('returns undefined for a model it does not price, never a zero', () => {
    // A zero would sum into a total and read as "this call was free".
    expect(ratesFor('anthropic/some-model-we-have-not-met')).toBeUndefined()
  })
})

describe('reading usage off a result', () => {
  it('prefers the decomposed form and finds it reconciled', () => {
    const usage = readUsage({ usage: LIVE_USAGE })
    expect(usage).toBeDefined()
    expect(usage!.inputTokens).toBe(838)
    expect(usage!.uncachedInputTokens).toBe(838)
    expect(usage!.outputTokens).toBe(73)
    expect(usage!.reasoningTokens).toBe(69)
    expect(usage!.reconciled).toBe(true)
  })

  it('falls back to the flat fields and says the split is unverified', () => {
    const usage = readUsage({
      usage: { inputTokens: 1000, cachedInputTokens: 600, outputTokens: 50 },
    })
    expect(usage!.uncachedInputTokens).toBe(400)
    expect(usage!.cachedInputTokens).toBe(600)
    expect(usage!.reconciled).toBe(false)
  })

  it('flags a decomposition whose parts do not add up', () => {
    const usage = readUsage({
      usage: { raw: { inputTokens: { total: 1000, noCache: 100, cacheRead: 100, cacheWrite: 0 } } },
    })
    expect(usage!.reconciled).toBe(false)
  })

  it('has nothing to say about a call that never answered', () => {
    expect(readUsage({})).toBeUndefined()
    expect(readUsage(null)).toBeUndefined()
  })
})

describe('what those tokens cost', () => {
  const rates = ratesFor('claude-opus-5-5')!

  it('bills output at the output rate, thinking included', () => {
    const cost = costOf(
      {
        inputTokens: 0,
        uncachedInputTokens: 0,
        cachedInputTokens: 0,
        cacheWriteTokens: 0,
        outputTokens: 1_000_000,
        reasoningTokens: 900_000,
        reconciled: true,
      },
      rates,
    )
    expect(cost.totalUsd).toBeCloseTo(20.0, 6)
  })

  it('makes a cached call cheaper than an uncached one of the same size', () => {
    // The bug this guards: reading `inputTokens` as if it excluded cache
    // reads, and so billing cached tokens twice — once at the cache rate and
    // once at the full one. That failure is invisible in a total and shows up
    // as caching not appearing to help.
    const shape = { outputTokens: 0, reasoningTokens: 0, reconciled: true }
    const cold = costOf(
      { ...shape, inputTokens: 1_000_000, uncachedInputTokens: 1_000_000, cachedInputTokens: 0, cacheWriteTokens: 0 },
      rates,
    )
    const warm = costOf(
      { ...shape, inputTokens: 1_000_000, uncachedInputTokens: 0, cachedInputTokens: 1_000_000, cacheWriteTokens: 0 },
      rates,
    )
    expect(cold.totalUsd).toBeCloseTo(4.0, 6)
    expect(warm.totalUsd).toBeCloseTo(0.2, 6)
    expect(warm.totalUsd).toBeLessThan(cold.totalUsd / 10)
  })
})

describe('the ledger', () => {
  let dir: string
  let url: string
  let ledger: Ledger

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'atelier-ledger-'))
    url = `file:${join(dir, 'test.db')}`
    resetSharedLedger()
    ledger = await openLedger(url)
  })

  afterEach(() => {
    ledger.close()
    resetSharedLedger()
    rmSync(dir, { recursive: true, force: true })
  })

  it('prices a known model and reads the figure back', async () => {
    await ledger.record({
      workflow: 'componentPass',
      step: 'judge/round-1',
      subject: 'Button',
      model: 'anthropic/claude-opus-5-5',
      ok: true,
      ms: 4200,
      usage: readUsage({ usage: LIVE_USAGE }),
    })

    const [total] = await ledger.totals()
    expect(total!.calls).toBe(1)
    expect(total!.inputTokens).toBe(838)
    expect(total!.unpriced).toBe(0)
    // 838 input at $4/MTok + 73 output at $20/MTok.
    expect(total!.costUsd).toBeCloseTo((838 * 4 + 73 * 20) / 1_000_000, 9)
  })

  it('records an unknown model as unpriced rather than free', async () => {
    await ledger.record({
      step: 'judge',
      model: 'anthropic/a-model-with-no-rate-card',
      ok: true,
      ms: 100,
      usage: readUsage({ usage: LIVE_USAGE }),
    })

    const [total] = await ledger.totals()
    expect(total!.costUsd).toBe(0) // SUM over a NULL
    expect(total!.unpriced).toBe(1) // …which is why this count has to exist

    const [row] = await ledger.recent()
    expect(row!.costUsd).toBeNull()
    expect(row!.inputTokens).toBe(838) // the tokens are still known
  })

  it('records a call that failed, so a bad run is not a free run', async () => {
    await ledger.record({
      step: 'judge',
      model: 'anthropic/claude-opus-5-5',
      ok: false,
      error: 'timed out after 120000ms',
      ms: 120_000,
    })

    const [total] = await ledger.totals()
    expect(total!.calls).toBe(1)
    expect(total!.failed).toBe(1)
    expect(total!.ms).toBe(120_000)

    const [row] = await ledger.recent()
    expect(row!.ok).toBe(false)
  })

  it('groups a run so one pass has one figure', async () => {
    for (const step of ['judge/round-1', 'judge/round-2']) {
      await ledger.record({
        runId: 'run-abc',
        workflow: 'componentPass',
        step,
        model: 'anthropic/claude-opus-5-5',
        ok: true,
        ms: 1000,
        usage: readUsage({ usage: LIVE_USAGE }),
      })
    }

    const [run] = await ledger.runs()
    expect(run!.runId).toBe('run-abc')
    expect(run!.calls).toBe(2)
    expect(run!.costUsd).toBeCloseTo((2 * (838 * 4 + 73 * 20)) / 1_000_000, 9)
  })

  it('books a real adapter call without the adapter knowing what a token costs', async () => {
    // The consumer test: drive the actual code path a judged pass uses, with
    // only the provider replaced, then query the ledger for the answer.
    const agent = {
      generate: async () => ({ object: { score: 62 }, usage: LIVE_USAGE }),
    } as unknown as Agent

    const model = judgeModelFromAgent(
      agent,
      'anthropic/claude-opus-5-5',
      recorderFor({ runId: 'run-xyz', workflow: 'componentPass', step: 'judge/round-1' }, url),
    )

    const answer = await model.generate({
      instructions: 'rubric',
      images: [],
      prompt: 'facts',
      subject: 'Checkbox',
    })
    expect(answer).toEqual({ score: 62 })

    const [row] = await (await openLedger(url)).recent()
    expect(row!.subject).toBe('Checkbox')
    expect(row!.step).toBe('judge/round-1')
    expect(row!.inputTokens).toBe(838)
    expect(row!.reconciled).toBe(true)
    expect(row!.costUsd).toBeCloseTo((838 * 4 + 73 * 20) / 1_000_000, 9)
  })

  it('books a thrown call and still lets the error through', async () => {
    const agent = {
      generate: async () => {
        throw new Error('503 overloaded')
      },
    } as unknown as Agent

    const model = judgeModelFromAgent(
      agent,
      'anthropic/claude-opus-5-5',
      recorderFor({ step: 'judge' }, url),
    )

    await expect(
      model.generate({ instructions: '', images: [], prompt: '', subject: 'Dialog' }),
    ).rejects.toThrow('503 overloaded')

    const [row] = await (await openLedger(url)).recent()
    expect(row!.ok).toBe(false)
    expect(row!.subject).toBe('Dialog')
  })
})

describe('the summary both readers use', () => {
  const row = (over: Partial<StepTotal> = {}): StepTotal => ({
    workflow: 'measure-judge',
    step: 'stability',
    model: 'anthropic/claude-opus-5-5',
    calls: 1,
    failed: 0,
    unpriced: 0,
    unreconciled: 0,
    inputTokens: 0,
    cachedInputTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: 0,
    costUsd: 0,
    ms: 0,
    ...over,
  })

  it('refuses to split a bill that spans two rate cards', () => {
    // $4 and $0.10 input averaged into one ratio is a number true of nothing.
    const summary = summarise([
      row({ model: 'anthropic/claude-opus-5-5', inputTokens: 1000 }),
      row({ model: 'anthropic/claude-haiku-5-5', inputTokens: 1000 }),
    ])
    expect(summary.split).toBeNull()
    expect(summary.inputTokens).toBe(2000) // the tokens still add up
  })

  it('puts output at four fifths of the bill, as the real rows do', () => {
    // The measured shape on 2026-12-03: ~2.1k in, ~1.4k out per judge call.
    const summary = summarise([row({ calls: 3, inputTokens: 6345, outputTokens: 4138 })])
    const { split } = summary
    expect(split).not.toBeNull()
    const share = split!.outputUsd / (split!.inputUsd + split!.outputUsd)
    expect(share).toBeGreaterThan(0.75)
    expect(split!.outputMultiple).toBe(5)
  })

  it('counts a cache write as a cost and a cache read as a saving', () => {
    const summary = summarise([
      row({ calls: 1, inputTokens: 2115, cacheWriteTokens: 1462, outputTokens: 0 }),
    ])
    // A write bills at 1.25x, so on its own it is a loss, not a win.
    expect(summary.split!.cacheWriteOverheadUsd).toBeCloseTo((1462 * 1.0) / 1_000_000, 9)
    expect(summary.split!.cacheSavedUsd).toBe(0)

    const read = summarise([
      row({ calls: 1, inputTokens: 2115, cachedInputTokens: 1462, outputTokens: 0 }),
    ])
    expect(read.split!.cacheSavedUsd).toBeCloseTo((1462 * 3.8) / 1_000_000, 9)
    expect(read.split!.cacheWriteOverheadUsd).toBe(0)
  })

  it('states the ceiling on caching rather than implying there is none', () => {
    // Everything already cached: no headroom left, whatever the bill.
    const done = summarise([
      row({ calls: 1, inputTokens: 1000, cachedInputTokens: 1000, outputTokens: 1000 }),
    ])
    expect(done.split!.remainingCacheHeadroomShare).toBeCloseTo(0, 9)

    // Nothing cached and no output: caching everything is the whole bill.
    const all = summarise([row({ calls: 1, inputTokens: 1000, outputTokens: 0 })])
    expect(all.split!.remainingCacheHeadroomShare).toBeCloseTo(0.95, 2)
  })
})
