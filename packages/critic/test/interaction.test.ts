import { describe, expect, test } from 'vitest'
import { fileURLToPath } from 'node:url'
import { checkInteractions } from '../src/rendered/interaction.js'
import { contractFor } from '../src/rendered/patterns/index.js'

const dir = (name: string) => fileURLToPath(new URL(`./fixtures/${name}/`, import.meta.url))

/**
 * A contract that never fires looks exactly like a contract that passes, so
 * each one gets an implementation that renders correctly and behaves wrongly.
 * Every failure below is invisible to the markup, contrast and ARIA checks.
 */
describe('the modal dialog contract rejects a naive dialog', () => {
  const outcome = checkInteractions({
    componentDir: dir('naivedialog'),
    componentName: 'naivedialog',
    ariaPattern: 'dialog (modal)',
    tokensCss: ':root { --at-surface: #fff; --at-text: #111; }',
    schemes: ['light'],
  })

  test('runs the dialog contract at all', async () => {
    expect((await outcome).contract).toBe('dialog')
  }, 60_000)

  test('catches focus never entering the dialog', async () => {
    const messages = (await outcome).findings.map((f) => f.message).join('\n')
    expect(messages).toContain('focus stayed outside')
  }, 60_000)

  test('catches the missing backdrop', async () => {
    const messages = (await outcome).findings.map((f) => f.message).join('\n')
    expect(messages).toContain('no backdrop')
  }, 60_000)

  test('catches focus escaping the modal', async () => {
    const messages = (await outcome).findings.map((f) => f.message).join('\n')
    expect(messages).toContain('focus escaped')
  }, 60_000)

  test('catches Escape doing nothing', async () => {
    const messages = (await outcome).findings.map((f) => f.message).join('\n')
    expect(messages).toContain('Escape did not close')
  }, 60_000)

  test('every finding names a fix', async () => {
    for (const f of (await outcome).findings) expect(f.fix.length).toBeGreaterThan(10)
  }, 60_000)
})

describe('the tabs contract rejects a tablist with no roving focus', () => {
  const outcome = checkInteractions({
    componentDir: dir('naivetabs'),
    componentName: 'naivetabs',
    ariaPattern: 'tabs (tablist / tab / tabpanel)',
    tokensCss: ':root { --at-surface: #fff; --at-text: #111; }',
    schemes: ['light'],
  })

  test('catches three tab stops where there should be one', async () => {
    const messages = (await outcome).findings.map((f) => f.message).join('\n')
    expect(messages).toContain('3 tab stops')
  }, 60_000)

  test('catches arrows not moving focus', async () => {
    const messages = (await outcome).findings.map((f) => f.message).join('\n')
    expect(messages).toContain('ArrowRight did not move focus')
  }, 60_000)
})

describe('the radio group contract rejects N independent buttons', () => {
  const outcome = checkInteractions({
    componentDir: dir('naiveradio'),
    componentName: 'naiveradio',
    ariaPattern: 'radiogroup / radio',
    tokensCss: ':root { --at-surface: #fff; --at-text: #111; }',
    schemes: ['light'],
  })

  test('catches three tab stops where there should be one', async () => {
    const messages = (await outcome).findings.map((f) => f.message).join('\n')
    expect(messages).toContain('3 tab stops')
  }, 60_000)

  test('catches arrows doing nothing', async () => {
    const messages = (await outcome).findings.map((f) => f.message).join('\n')
    expect(messages).toContain('ArrowDown did not move focus')
  }, 60_000)
})

describe('the slider contract rejects a drag-only slider', () => {
  const outcome = checkInteractions({
    componentDir: dir('naiveslider'),
    componentName: 'naiveslider',
    ariaPattern: 'slider',
    tokensCss: ':root { --at-surface: #fff; --at-text: #111; }',
    schemes: ['light'],
  })

  test('catches arrows not stepping the value', async () => {
    const messages = (await outcome).findings.map((f) => f.message).join('\n')
    expect(messages).toContain('ArrowRight did not increase')
  }, 60_000)

  test('catches End not jumping to the maximum', async () => {
    const messages = (await outcome).findings.map((f) => f.message).join('\n')
    expect(messages).toContain('End did not jump')
  }, 60_000)

  test('catches Home not jumping to the minimum', async () => {
    const messages = (await outcome).findings.map((f) => f.message).join('\n')
    expect(messages).toContain('Home did not jump')
  }, 60_000)

  test('every finding names a fix', async () => {
    const found = (await outcome).findings
    expect(found.length).toBeGreaterThan(2)
    for (const f of found) expect(f.fix.length).toBeGreaterThan(10)
  }, 60_000)
})

describe('the registry', () => {
  test('matches a claimed pattern by prefix', () => {
    expect(contractFor('dialog (modal)')?.pattern).toBe('dialog')
    expect(contractFor('tabs (tablist / tab / tabpanel)')?.pattern).toBe('tabs')
  })

  test('returns nothing for a pattern with no contract', () => {
    expect(contractFor('button')).toBeUndefined()
    expect(contractFor('switch')).toBeUndefined()
    expect(contractFor('checkbox')).toBeUndefined()
  })

  test('slider now has a contract', () => {
    expect(contractFor('slider')?.pattern).toBe('slider')
  })
})
