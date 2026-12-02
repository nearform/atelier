import { finding, type PatternContract } from './contract.js'
import type { Finding } from '../../finding.js'

/**
 * WAI-ARIA tabs.
 *
 * The contract that matters is the keyboard one: a tablist is a SINGLE tab
 * stop, arrows move between tabs, and a disabled tab stays reachable so it can
 * be announced. Get that wrong and a keyboard user tabs through every tab in
 * the list to reach the content — which is exactly what the pattern exists to
 * prevent, and which no screenshot reveals.
 */
export const tabsPattern: PatternContract = {
  pattern: 'tabs',
  description: 'Tabs: one tab stop, arrows traverse, disabled tabs stay reachable.',

  async run({ page, prefix, scheme }) {
    const findings: Finding[] = []
    const where = (what: string) => `${what} · ${scheme}`
    const tabs = page.locator(`.${prefix}-tab`)
    const count = await tabs.count()

    if (count < 2) {
      return [
        finding(
          'interaction',
          where('fewer than two tabs rendered; the pattern cannot be exercised'),
          'Give the interaction template at least two tabs.',
        ),
      ]
    }

    // --- exactly one tab stop ---------------------------------------------
    const tabIndexes = await tabs.evaluateAll((els) =>
      els.map((el) => (el as HTMLElement).tabIndex),
    )
    const stops = tabIndexes.filter((t) => t >= 0).length
    if (stops !== 1) {
      findings.push(
        finding(
          'interaction',
          where(`the tablist has ${stops} tab stops; a tablist must have exactly one`),
          'Use roving focus: the selected tab has tabindex 0, the rest -1.',
        ),
      )
    }

    // --- arrows move focus --------------------------------------------------
    const nameOfFocused = () =>
      page.evaluate(() => document.activeElement?.textContent?.trim() ?? null)

    await tabs.first().focus()
    const first = await nameOfFocused()
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(30)
    const afterRight = await nameOfFocused()

    if (afterRight === first) {
      findings.push(
        finding(
          'interaction',
          where('ArrowRight did not move focus between tabs'),
          'Arrow keys traverse a tablist; Tab is for leaving it.',
        ),
      )
    }

    // --- a disabled tab is still reachable ---------------------------------
    const disabledLabel = await tabs.evaluateAll((els) => {
      const el = els.find(
        (e) => e.hasAttribute('disabled') || e.getAttribute('aria-disabled') === 'true',
      )
      return el?.textContent?.trim() ?? null
    })
    if (disabledLabel) {
      let reached = false
      for (let i = 0; i < count + 1; i++) {
        if ((await nameOfFocused()) === disabledLabel) {
          reached = true
          break
        }
        await page.keyboard.press('ArrowRight')
        await page.waitForTimeout(20)
      }
      if (!reached) {
        findings.push(
          finding(
            'interaction',
            where(`the disabled tab "${disabledLabel}" cannot be reached with arrows`),
            'A disabled tab stays focusable so it can be announced — it just cannot be selected.',
            1,
          ),
        )
      } else {
        const selected = await page.evaluate(
          () => document.activeElement?.getAttribute('aria-selected') === 'true',
        )
        if (selected) {
          findings.push(
            finding(
              'interaction',
              where('a disabled tab became selected'),
              'Moving focus onto a disabled tab must not select it.',
            ),
          )
        }
      }
    }

    // --- Tab leaves the tablist in one press --------------------------------
    await tabs.first().focus()
    await page.keyboard.press('Tab')
    await page.waitForTimeout(30)
    const leftTheList = await page.evaluate(
      (sel) => document.activeElement?.closest(sel) === null,
      `.${prefix}-list`,
    )
    if (!leftTheList) {
      findings.push(
        finding(
          'interaction',
          where('Tab moved focus to another tab instead of out of the tablist'),
          'One Tab press leaves the list — that is the point of a single tab stop.',
        ),
      )
    }

    return findings
  },
}
