import { finding, type PatternContract } from './contract.js'
import type { Finding } from '../../finding.js'

/**
 * WAI-ARIA modal dialog.
 *
 * Everything here is behaviour a user meets and a screenshot cannot show:
 * where focus goes, whether it can escape, what Escape does, and where focus
 * lands afterwards. A dialog that looks perfect and strands a keyboard user
 * behind it is a worse component than one that looks wrong.
 */
export const dialogModal: PatternContract = {
  pattern: 'dialog',
  description: 'Modal dialog: opens from its trigger, traps focus, Escape dismisses, focus returns.',

  async run({ page, prefix, scheme }) {
    const findings: Finding[] = []
    const where = (what: string) => `${what} · ${scheme}`
    const trigger = page.locator(`.${prefix}-trigger`).first()
    const content = page.locator(`.${prefix}-content`).first()

    if ((await trigger.count()) === 0) {
      return [
        finding(
          'interaction',
          where('no trigger found; the dialog cannot be opened by a user'),
          `Render a .${prefix}-trigger in the interaction template.`,
        ),
      ]
    }

    // --- starts closed ----------------------------------------------------
    if (await content.count()) {
      if (await content.isVisible()) {
        findings.push(
          finding(
            'interaction',
            where('the dialog is already open before anything was clicked'),
            'A modal should start closed unless it is explicitly controlled open.',
          ),
        )
      }
    }

    // --- opens from the trigger -------------------------------------------
    await trigger.focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(50)

    if ((await content.count()) === 0 || !(await content.isVisible())) {
      return [
        ...findings,
        finding(
          'interaction',
          where('pressing Enter on the trigger did not open the dialog'),
          'A trigger must be operable from the keyboard, not the pointer alone.',
        ),
      ]
    }

    // --- focus moves into the dialog --------------------------------------
    const focusInside = await page.evaluate(
      (sel) => {
        const el = document.querySelector(sel)
        return el ? el.contains(document.activeElement) : false
      },
      `.${prefix}-content`,
    )
    if (!focusInside) {
      findings.push(
        finding(
          'interaction',
          where('focus stayed outside the dialog after it opened'),
          'Move focus into the dialog on open, or a keyboard user has to hunt for it.',
        ),
      )
    }

    // --- a backdrop exists -------------------------------------------------
    const backdrop = page.locator(`.${prefix}-backdrop`).first()
    if ((await backdrop.count()) === 0) {
      findings.push(
        finding(
          'interaction',
          where('a modal dialog rendered no backdrop'),
          'A modal needs a backdrop: it dims what is now unavailable and catches outside clicks.',
          1,
        ),
      )
    }

    // --- focus is trapped ---------------------------------------------------
    // Tab further than the dialog has stops: if focus can leave, it will.
    let escaped: string | null = null
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab')
      const outside = await page.evaluate(
        (sel) => {
          const el = document.querySelector(sel)
          const active = document.activeElement
          if (!el || !active || active === document.body) return null
          return el.contains(active)
            ? null
            : `${active.tagName.toLowerCase()}.${active.className || '-'}`
        },
        `.${prefix}-content`,
      )
      if (outside) {
        escaped = outside
        break
      }
    }
    if (escaped) {
      findings.push(
        finding(
          'interaction',
          where(`focus escaped the open modal to ${escaped}`),
          'Trap focus inside a modal while it is open; everything behind it is unavailable.',
        ),
      )
    }

    // --- Escape dismisses, and focus comes back ----------------------------
    await page.keyboard.press('Escape')
    await page.waitForTimeout(120)

    const stillOpen = (await content.count()) > 0 && (await content.isVisible())
    if (stillOpen) {
      findings.push(
        finding(
          'interaction',
          where('Escape did not close the dialog'),
          'Escape must dismiss a modal. It is the only exit some users have.',
        ),
      )
    } else {
      const returned = await page.evaluate(
        (sel) => document.activeElement?.closest(sel) !== null,
        `.${prefix}-trigger`,
      )
      if (!returned) {
        findings.push(
          finding(
            'interaction',
            where('focus did not return to the trigger after the dialog closed'),
            'Return focus to whatever opened it, or the user is dropped at the top of the page.',
          ),
        )
      }
    }

    return findings
  },
}
