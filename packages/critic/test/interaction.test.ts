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

  test('covers every pattern the catalogue claims', () => {
    // These four were the ones left behind: their keyboard behaviour is
    // mostly native and mostly one key, which made them easy to defer and
    // does not make them free.
    expect(contractFor('button')?.pattern).toBe('button')
    expect(contractFor('switch')?.pattern).toBe('switch')
    expect(contractFor('checkbox')?.pattern).toBe('checkbox')
    expect(contractFor('textbox')?.pattern).toBe('textbox')
    expect(contractFor('slider')?.pattern).toBe('slider')
    expect(contractFor('radiogroup / radio')?.pattern).toBe('radiogroup')
  })

  test('still returns nothing for a pattern nobody has written one for', () => {
    // The registry must keep being able to say "no contract" — otherwise
    // adding a component with a new pattern silently looks like a pass.
    expect(contractFor('combobox')).toBeUndefined()
    expect(contractFor('treegrid')).toBeUndefined()
  })
})

describe('the button contract rejects a div that thinks it is a button', () => {
  const outcome = checkInteractions({
    componentDir: dir('naivebutton'),
    componentName: 'naivebutton',
    ariaPattern: 'button',
    tokensCss: ':root { --at-surface: #fff; --at-text: #111; }',
    schemes: ['light'],
  })

  test('runs the button contract', async () => {
    expect((await outcome).contract).toBe('button')
  }, 60_000)

  test('catches Space not activating it', async () => {
    // The whole defect. Right role, right tabindex, an accessible name, a
    // focus ring, and a click handler that is perfect with a mouse.
    const messages = (await outcome).findings.map((f) => f.message).join('\n')
    expect(messages).toContain('Space does not activate')
  }, 60_000)

  test('reports it as blocking', async () => {
    expect((await outcome).findings.every((f) => f.severity <= 1)).toBe(true)
  }, 60_000)
})

describe('the switch contract rejects a switch nobody is told about', () => {
  const outcome = checkInteractions({
    componentDir: dir('naiveswitch'),
    componentName: 'naiveswitch',
    ariaPattern: 'switch',
    tokensCss: ':root { --at-surface: #fff; --at-text: #111; }',
    schemes: ['light'],
  })

  test('runs the switch contract', async () => {
    expect((await outcome).contract).toBe('switch')
  }, 60_000)

  test('catches Space doing nothing', async () => {
    const messages = (await outcome).findings.map((f) => f.message).join('\n')
    expect(messages).toContain('Space does not toggle')
  }, 60_000)

  test('catches the visual state moving while the accessible state does not', async () => {
    // The quiet one. A mouse user watches the track slide; a screen reader is
    // told "off" for the rest of the session.
    const messages = (await outcome).findings.map((f) => f.message).join('\n')
    expect(messages).toContain('changed its visual state but not its accessible one')
  }, 60_000)
})

describe('the checkbox contract rejects a checkbox that only goes one way', () => {
  const outcome = checkInteractions({
    componentDir: dir('naivecheckbox'),
    componentName: 'naivecheckbox',
    ariaPattern: 'checkbox',
    tokensCss: ':root { --at-surface: #fff; --at-text: #111; }',
    schemes: ['light'],
  })

  test('runs the checkbox contract', async () => {
    expect((await outcome).contract).toBe('checkbox')
  }, 60_000)

  test('catches a toggle that will not untoggle', async () => {
    // A contract that pressed Space once would pass this, which is why it
    // presses twice. A demo checks the box; nobody unchecks it.
    const messages = (await outcome).findings.map((f) => f.message).join('\n')
    expect(messages).toContain('on but not back off')
  }, 60_000)
})

describe('the textbox contract rejects a div that is announced as a text field', () => {
  const outcome = checkInteractions({
    componentDir: dir('naivetextbox'),
    componentName: 'naivetextbox',
    ariaPattern: 'textbox',
    tokensCss: ':root { --at-surface: #fff; --at-text: #111; }',
    schemes: ['light'],
  })

  test('runs the textbox contract', async () => {
    expect((await outcome).contract).toBe('textbox')
  }, 60_000)

  test('catches that nothing can be typed into it', async () => {
    const messages = (await outcome).findings.map((f) => f.message).join('\n')
    expect(messages).toContain('typing into the text field changes nothing')
  }, 60_000)
})
