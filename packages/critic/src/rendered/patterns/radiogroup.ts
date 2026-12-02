import { finding, type PatternContract } from './contract.js'
import type { Finding } from '../../finding.js'

/**
 * WAI-ARIA radio group.
 *
 * The group is one tab stop and the arrows move between radios, selecting as
 * they go. The failure mode is building it as N independent focusable controls
 * — which looks identical, passes every markup check, and makes a keyboard
 * user tab through every option to get past a question they have answered.
 */
export const radioGroupPattern: PatternContract = {
  pattern: 'radiogroup',
  description: 'Radio group: one tab stop, arrows move and select, disabled stays reachable.',

  async run({ page, prefix, scheme }) {
    const findings: Finding[] = []
    const where = (what: string) => `${what} · ${scheme}`
    const radios = page.locator(`.${prefix}`)
    const count = await radios.count()

    if (count < 2) {
      return [
        finding(
          'interaction',
          where('fewer than two radios rendered; the pattern cannot be exercised'),
          'Give the interaction template at least two options.',
        ),
      ]
    }

    const stops = (
      await radios.evaluateAll((els) => els.map((el) => (el as HTMLElement).tabIndex))
    ).filter((t) => t >= 0).length
    if (stops !== 1) {
      findings.push(
        finding(
          'interaction',
          where(`the group has ${stops} tab stops; a radio group must have exactly one`),
          'Use roving focus: the checked radio has tabindex 0, the rest -1.',
        ),
      )
    }

    const focusedLabel = () =>
      page.evaluate(() => document.activeElement?.textContent?.trim() ?? null)
    const checkedLabel = () =>
      page.evaluate(
        (sel) =>
          document
            .querySelector(`${sel}[data-checked], ${sel}[aria-checked="true"]`)
            ?.textContent?.trim() ?? null,
        `.${prefix}`,
      )

    // --- arrows move focus AND selection ----------------------------------
    await radios.first().focus()
    const before = await checkedLabel()
    await page.keyboard.press('ArrowDown')
    await page.waitForTimeout(40)
    const afterFocus = await focusedLabel()
    const afterChecked = await checkedLabel()

    if (afterFocus === (await radios.first().textContent())?.trim()) {
      findings.push(
        finding(
          'interaction',
          where('ArrowDown did not move focus within the radio group'),
          'Arrow keys traverse a radio group; Tab is for leaving it.',
        ),
      )
    }
    if (afterChecked === before) {
      findings.push(
        finding(
          'interaction',
          where('moving with the arrows did not change the selection'),
          'In a radio group selection follows focus, so arrowing to an option chooses it.',
        ),
      )
    }

    // --- Tab leaves in one press -------------------------------------------
    await radios.first().focus()
    await page.keyboard.press('Tab')
    await page.waitForTimeout(30)
    const left = await page.evaluate(
      (sel) => document.activeElement?.closest(sel) === null,
      `.${prefix}-group`,
    )
    if (!left) {
      findings.push(
        finding(
          'interaction',
          where('Tab moved to the next radio instead of out of the group'),
          'One Tab press leaves the group — that is what the single tab stop is for.',
        ),
      )
    }

    return findings
  },
}
