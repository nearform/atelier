import { finding, type PatternContract } from './contract.js'
import type { Finding } from '../../finding.js'

/**
 * WAI-ARIA textbox.
 *
 * The contract is the obvious one, which is exactly why it is worth checking:
 * you can type into it, and what you typed is what it holds.
 *
 * The failure this catches is the fake input — a styled `<div role="textbox"
 * tabindex="0">` with no `contenteditable`, or a control whose value is held
 * somewhere the platform cannot see. It takes focus, it is announced as a
 * text field, it has a label and a visible focus ring, and every check in
 * this suite passes it. Then nothing happens when you type.
 */
export const textboxPattern: PatternContract = {
  pattern: 'textbox',
  description: 'Textbox: it takes typed input, and holds what was typed.',

  async run({ page, prefix, scheme }) {
    const findings: Finding[] = []
    const where = (what: string) => `${what} · ${scheme}`

    const control = page
      .locator(
        `.${prefix}[role="textbox"], .${prefix} [role="textbox"], ` +
          `input.${prefix}, textarea.${prefix}, .${prefix} input, .${prefix} textarea`,
      )
      .first()

    if ((await control.count()) === 0) {
      return [
        finding(
          'interaction',
          where(`no text field matching .${prefix} was rendered`),
          'Check the interaction template renders the component.',
        ),
      ]
    }

    const value = (): Promise<string> =>
      control.evaluate((el) =>
        el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
          ? el.value
          : (el.textContent ?? ''),
      )

    await control.focus()
    if (!(await control.evaluate((el) => el === document.activeElement))) {
      findings.push(
        finding(
          'interaction',
          where('the text field cannot take keyboard focus'),
          'Use a native <input> or <textarea>.',
        ),
      )
      return findings
    }

    const before = await value()
    const typed = 'ada'
    await page.keyboard.type(typed)
    const after = await value()

    if (after === before) {
      findings.push(
        finding(
          'interaction',
          where('typing into the text field changes nothing'),
          'Use a native <input> or <textarea>. A div with role="textbox" and no ' +
            'contenteditable is announced as a text field and cannot be typed into.',
        ),
      )
      return findings
    }

    if (!after.includes(typed)) {
      findings.push(
        finding(
          'interaction',
          where(`typed "${typed}" but the field holds "${after}"`),
          'The control must hold what was typed; check the value is not being ' +
            'transformed or dropped on the way in.',
        ),
      )
    }

    return findings
  },
}
