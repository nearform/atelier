import { finding, type PatternContract } from './contract.js'
import type { Finding } from '../../finding.js'

/**
 * WAI-ARIA button.
 *
 * One requirement, and it is the one everybody gets wrong: a button is
 * activated by **both** Space and Enter.
 *
 * `<div role="button" tabindex="0" onClick={…}>` is the canonical failure. It
 * has the right role, it takes focus, axe is satisfied, it looks and behaves
 * perfectly under a mouse — and a keyboard user pressing Space gets nothing,
 * or scrolls the page. Nothing that reads markup can tell the difference,
 * because the markup is fine.
 *
 * Activation is observed by listening for a `click` event rather than by
 * asking the component to report one. A real `<button>` synthesises a click
 * from both keys; an element that only has a click handler never sees one. So
 * the discriminator needs no cooperation from the component under test, which
 * is what makes it a contract rather than a convention.
 */
export const buttonPattern: PatternContract = {
  pattern: 'button',
  description: 'Button: Space and Enter both activate it.',

  async run({ page, prefix, scheme }) {
    const findings: Finding[] = []
    const where = (what: string) => `${what} · ${scheme}`

    const control = page
      .locator(`.${prefix}[role="button"], .${prefix}, button.${prefix}`)
      .first()

    if ((await control.count()) === 0) {
      return [
        finding(
          'interaction',
          where(`no element matching .${prefix} was rendered`),
          'Check the interaction template renders the component.',
        ),
      ]
    }

    // Count activations the way the platform delivers them.
    await control.evaluate((el) => {
      const node = el as HTMLElement & { __clicks?: number }
      node.__clicks = 0
      node.addEventListener('click', () => {
        node.__clicks = (node.__clicks ?? 0) + 1
      })
    })

    const clicks = () =>
      control.evaluate((el) => (el as HTMLElement & { __clicks?: number }).__clicks ?? 0)

    await control.focus()
    if (!(await control.evaluate((el) => el === document.activeElement))) {
      findings.push(
        finding(
          'interaction',
          where('the button cannot take keyboard focus'),
          'Use a <button>, or give the element tabindex="0".',
        ),
      )
      return findings
    }

    await page.keyboard.press('Space')
    const afterSpace = await clicks()
    if (afterSpace === 0) {
      findings.push(
        finding(
          'interaction',
          where('Space does not activate the button'),
          'Use a native <button>. A click handler on a div is not activated by Space.',
        ),
      )
    }

    await page.keyboard.press('Enter')
    if ((await clicks()) === afterSpace) {
      findings.push(
        finding(
          'interaction',
          where('Enter does not activate the button'),
          'Use a native <button>, which activates on both Space and Enter.',
        ),
      )
    }

    return findings
  },
}
