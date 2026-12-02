import { finding, type PatternContract } from './contract.js'
import type { Finding } from '../../finding.js'

/**
 * WAI-ARIA slider.
 *
 * A slider is the control most often built pointer-only: drag the thumb and
 * it works, so it ships. From the keyboard it is then completely inert, and
 * nothing in the markup says so — the role, the min, the max and the value can
 * all be perfectly correct on a control nobody can operate without a mouse.
 *
 * Arrows step, Home and End jump to the ends, and neither can leave the range.
 */
export const sliderPattern: PatternContract = {
  pattern: 'slider',
  description: 'Slider: arrows step, Home/End jump to the ends, the range is never exceeded.',

  async run({ page, prefix, scheme }) {
    const findings: Finding[] = []
    const where = (what: string) => `${what} · ${scheme}`
    const control = page.locator(`.${prefix} [role="slider"], .${prefix}[role="slider"]`).first()

    if ((await control.count()) === 0) {
      return [
        finding(
          'interaction',
          where('nothing with role="slider" rendered, so there is nothing to operate'),
          'The focusable control must carry role="slider" — on a native input that comes from type="range".',
        ),
      ]
    }

    /** The value, however the control expresses it. */
    const read = () =>
      control.evaluate((el) => {
        const aria = el.getAttribute('aria-valuenow')
        if (aria !== null) return Number(aria)
        const value = (el as HTMLInputElement).value
        return value === undefined || value === '' ? null : Number(value)
      })

    const bounds = await control.evaluate((el) => {
      const input = el as HTMLInputElement
      const min = el.getAttribute('aria-valuemin') ?? input.min
      const max = el.getAttribute('aria-valuemax') ?? input.max
      return {
        min: min === '' || min == null ? null : Number(min),
        max: max === '' || max == null ? null : Number(max),
      }
    })

    if (bounds.min === null || bounds.max === null) {
      findings.push(
        finding(
          'interaction',
          where('the slider declares no minimum or maximum'),
          'Set aria-valuemin and aria-valuemax (or min and max on a range input) — a value with no range cannot be announced.',
        ),
      )
    }

    const start = await read()
    if (start === null) {
      return [
        ...findings,
        finding(
          'interaction',
          where('the slider exposes no current value'),
          'Set aria-valuenow, or use a native range input whose value the browser maps for you.',
        ),
      ]
    }

    // Focus the control itself: it is often visually hidden inside the thumb,
    // so clicking would move the value before the keyboard is ever tested.
    await control.focus()
    const focused = await control.evaluate((el) => el === document.activeElement)
    if (!focused) {
      return [
        ...findings,
        finding(
          'interaction',
          where('the slider cannot take focus'),
          'The control must be focusable, or the keyboard can never reach it.',
        ),
      ]
    }

    // --- arrows step -------------------------------------------------------
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(30)
    const afterRight = await read()
    if (afterRight === null || afterRight <= start) {
      findings.push(
        finding(
          'interaction',
          where(`ArrowRight did not increase the value (stayed at ${start})`),
          'Arrow keys step a slider. Drag-only is a pointer-only control.',
        ),
      )
    }

    await page.keyboard.press('ArrowLeft')
    await page.waitForTimeout(30)
    const afterLeft = await read()
    if (afterLeft === null || afterLeft !== start) {
      findings.push(
        finding(
          'interaction',
          where(`ArrowLeft did not step back to ${start} (got ${afterLeft})`),
          'Left and Right must be symmetric: one step each, same size.',
        ),
      )
    }

    // --- Home and End jump to the ends -------------------------------------
    if (bounds.min !== null && bounds.max !== null) {
      await page.keyboard.press('End')
      await page.waitForTimeout(30)
      const atEnd = await read()
      if (atEnd !== bounds.max) {
        findings.push(
          finding(
            'interaction',
            where(`End did not jump to the maximum (${atEnd} vs ${bounds.max})`),
            'End goes to the maximum; without it a long range takes dozens of presses.',
            1,
          ),
        )
      }

      // --- and the range is never exceeded ---------------------------------
      await page.keyboard.press('ArrowRight')
      await page.waitForTimeout(30)
      const past = await read()
      if (past !== null && past > bounds.max) {
        findings.push(
          finding(
            'interaction',
            where(`the value went past the maximum to ${past}`),
            'Clamp at the bounds. A value outside the declared range is announced as nonsense.',
          ),
        )
      }

      await page.keyboard.press('Home')
      await page.waitForTimeout(30)
      const atHome = await read()
      if (atHome !== bounds.min) {
        findings.push(
          finding(
            'interaction',
            where(`Home did not jump to the minimum (${atHome} vs ${bounds.min})`),
            'Home goes to the minimum.',
            1,
          ),
        )
      }

      await page.keyboard.press('ArrowLeft')
      await page.waitForTimeout(30)
      const below = await read()
      if (below !== null && below < bounds.min) {
        findings.push(
          finding(
            'interaction',
            where(`the value went below the minimum to ${below}`),
            'Clamp at the bounds.',
          ),
        )
      }
    }

    return findings
  },
}
