import { finding, type ContractContext, type PatternContract } from './contract.js'
import type { Finding } from '../../finding.js'

/**
 * Switch and checkbox: the same contract, twice.
 *
 * Two things have to be true, and they fail independently:
 *
 *  1. **Space toggles it.** Both patterns are operated with Space. A control
 *     that only responds to a click is unusable from a keyboard, and looks
 *     perfect in every screenshot.
 *
 *  2. **The accessible state follows.** This is the quieter one. A toggle
 *     that flips `data-checked` so the CSS can restyle it, but never updates
 *     `aria-checked` (or the input's `checked`), *looks* like it works. A
 *     sighted mouse user sees it change. A screen-reader user is told nothing
 *     — the control is announced in the state it was born in, for the rest of
 *     the session.
 *
 * The second is checked by clicking rather than typing, so it is still
 * reported on a control whose keyboard support is missing: two separate
 * defects, two separate findings, rather than one failure masking the other.
 */

type ToggleState = { accessible: boolean | null; visual: boolean }

const READ_STATE = (el: Element): ToggleState => {
  const accessible = (() => {
    if (el instanceof HTMLInputElement) return el.checked
    const aria = el.getAttribute('aria-checked')
    return aria === null ? null : aria === 'true'
  })()

  // However the component chose to carry the state for its own CSS.
  //
  // Absence counts as "off", not as "no signal". The commonest way to style a
  // toggle is to ADD `data-checked` when it is on and leave it off otherwise
  // — which is what this repo's own switch recipe does. Reading the missing
  // attribute as unknown would make this check quietly inapplicable to the
  // most popular way of writing the bug it exists to find.
  const visual = (() => {
    const host = (el.closest('[data-checked],[data-state]') ?? el) as HTMLElement
    const state = host.getAttribute('data-state')
    if (state) return state === 'checked' || state === 'on'
    if (host.hasAttribute('data-checked')) {
      return host.getAttribute('data-checked') !== 'false'
    }
    return false
  })()

  return { accessible, visual }
}

function toggleContract(pattern: 'switch' | 'checkbox'): PatternContract {
  return {
    pattern,
    description: `${pattern[0]!.toUpperCase()}${pattern.slice(1)}: Space toggles it, and the accessible state follows.`,

    async run({ page, prefix, scheme }: ContractContext) {
      const findings: Finding[] = []
      const where = (what: string) => `${what} · ${scheme}`

      const control = page
        .locator(
          `.${prefix} [role="${pattern}"], .${prefix}[role="${pattern}"], ` +
            `.${prefix} input[type="checkbox"], .${prefix}input[type="checkbox"]`,
        )
        .first()

      if ((await control.count()) === 0) {
        return [
          finding(
            'interaction',
            where(`no element with role="${pattern}" was rendered`),
            `The component claims the ${pattern} pattern; the control must carry the role.`,
          ),
        ]
      }

      const read = (): Promise<ToggleState> => control.evaluate(READ_STATE)

      const start = await read()
      if (start.accessible === null) {
        findings.push(
          finding(
            'interaction',
            where(`the ${pattern} exposes no checked state at all`),
            'Set aria-checked, or use a native checkbox input.',
          ),
        )
        return findings
      }

      // --- Space toggles ---------------------------------------------------
      // Focused directly: the real control is often a visually hidden input
      // inside the thumb or the box, and clicking it would toggle the value
      // before the keyboard has been tested at all.
      await control.focus()
      await page.keyboard.press('Space')
      const afterSpace = await read()

      if (afterSpace.accessible === start.accessible) {
        findings.push(
          finding(
            'interaction',
            where(`Space does not toggle the ${pattern}`),
            `Use the shipped primitive, or handle Space. A ${pattern} that only ` +
              `responds to a pointer cannot be operated from a keyboard.`,
          ),
        )
      } else {
        // And back again. A toggle that only goes one way is still broken.
        await page.keyboard.press('Space')
        if ((await read()).accessible !== start.accessible) {
          findings.push(
            finding(
              'interaction',
              where(`Space toggles the ${pattern} on but not back off`),
              'The control must toggle in both directions.',
            ),
          )
        }
      }

      // --- the accessible state follows the visible one --------------------
      const before = await read()
      await control.evaluate((el) => (el as HTMLElement).click())
      const after = await read()

      const visuallyMoved = before.visual !== after.visual
      const accessiblyMoved = before.accessible !== after.accessible

      if (visuallyMoved && !accessiblyMoved) {
        findings.push(
          finding(
            'interaction',
            where(
              `the ${pattern} changed its visual state but not its accessible one: ` +
                `aria-checked stayed "${String(before.accessible)}"`,
            ),
            'Drive the styling from the same state assistive technology reads. ' +
              'A data attribute the CSS watches is not a state anyone is told about.',
          ),
        )
      }

      return findings
    },
  }
}

export const switchPattern = toggleContract('switch')
export const checkboxPattern = toggleContract('checkbox')
