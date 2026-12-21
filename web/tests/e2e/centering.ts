import type { Page } from '@playwright/test'

export interface OffCentre {
  button: string
  dx: number
  dy: number
}

/**
 * Buttons whose content is meant to be centred but isn't, by more than `tolerance` CSS pixels.
 *
 * "Centred" is what people see: text counts from the top of its capitals to its baseline (not the
 * invisible line box), icons and pictures by their own box. A button is checked on an axis only
 * when its own layout centres on that axis (flex or grid centring, or text-align: center), so
 * rows that are left-aligned on purpose are left alone.
 */
export function offCentre(page: Page, tolerance = 1): Promise<OffCentre[]> {
  return page.evaluate((tol) => {
    const canvas = document.createElement('canvas').getContext('2d')
    if (canvas === null) throw new Error('no canvas')
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && Number(s.opacity) > 0.05
    }
    const out: { button: string; dx: number; dy: number }[] = []
    for (const button of document.querySelectorAll<HTMLElement>('button, [role="button"], a[href]')) {
      if (!shown(button) || button.closest('[aria-hidden="true"], [inert]') !== null) continue
      const s = getComputedStyle(button)
      const flex = s.display.includes('flex')
      const grid = s.display.includes('grid')
      const column = flex && s.flexDirection.startsWith('column')
      const centred = (v: string) => v === 'center' || v === 'safe center'
      const checkX = flex
        ? centred(column ? s.alignItems : s.justifyContent)
        : grid
          ? centred(s.justifyItems) || centred(s.justifyContent)
          : s.textAlign === 'center'
      const checkY = flex
        ? centred(column ? s.justifyContent : s.alignItems)
        : grid && (centred(s.alignItems) || centred(s.alignContent))
      if (!checkX && !checkY) continue

      const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
      const add = (l: number, t: number, r: number, b: number) => {
        box.left = Math.min(box.left, l)
        box.top = Math.min(box.top, t)
        box.right = Math.max(box.right, r)
        box.bottom = Math.max(box.bottom, b)
      }
      // Decorations that sit on top of the button (badges, the sliding pill, ripples) don't count.
      const decoration = (el: Element | null) => {
        for (let e = el; e !== null && e !== button; e = e.parentElement) {
          const p = getComputedStyle(e).position
          if (p === 'absolute' || p === 'fixed') return true
        }
        return false
      }
      const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        if (node instanceof Element) {
          if (!shown(node) || decoration(node)) continue
          const es = getComputedStyle(node)
          const painted = !es.backgroundColor.endsWith(', 0)') && es.backgroundColor !== 'transparent'
          if (node instanceof SVGSVGElement || node instanceof HTMLImageElement || painted || es.backgroundImage !== 'none') {
            const r = node.getBoundingClientRect()
            add(r.left, r.top, r.right, r.bottom)
          }
          continue
        }
        const parent = node.parentElement
        if (parent === null || !(node.textContent ?? '').trim() || !shown(parent) || decoration(parent)) continue
        const ps = getComputedStyle(parent)
        canvas.font = `${ps.fontStyle} ${ps.fontWeight} ${ps.fontSize} ${ps.fontFamily}`
        const metrics = canvas.measureText('Hx')
        const cap = canvas.measureText('H').actualBoundingBoxAscent
        const range = document.createRange()
        range.selectNodeContents(node)
        for (const r of range.getClientRects()) {
          if (r.width < 1) continue
          // A text box is as tall as the font's ascent plus descent; the baseline sits ascent down.
          const baseline = r.top + metrics.fontBoundingBoxAscent + (r.height - metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2
          // A label cut off with "..." is only as wide as the part that shows.
          let left = r.left
          let right = r.right
          for (let e: Element | null = parent; e !== null && e !== button; e = e.parentElement) {
            if (getComputedStyle(e).overflowX === 'visible') continue
            const cut = e.getBoundingClientRect()
            left = Math.max(left, cut.left)
            right = Math.min(right, cut.right)
          }
          if (right > left) add(left, baseline - cap, right, baseline)
        }
      }
      if (box.left === Infinity) continue
      const r = button.getBoundingClientRect()
      const px = (v: string) => Number.parseFloat(v) || 0
      const inner = {
        left: r.left + px(s.borderLeftWidth) + px(s.paddingLeft),
        right: r.right - px(s.borderRightWidth) - px(s.paddingRight),
        top: r.top + px(s.borderTopWidth) + px(s.paddingTop),
        bottom: r.bottom - px(s.borderBottomWidth) - px(s.paddingBottom),
      }
      const dx = checkX ? (box.left + box.right) / 2 - (inner.left + inner.right) / 2 : 0
      const dy = checkY ? (box.top + box.bottom) / 2 - (inner.top + inner.bottom) / 2 : 0
      // Content that sticks out of its button is worse than off-centre.
      if (box.left < r.left - 1 || box.right > r.right + 1 || box.top < r.top - 1 || box.bottom > r.bottom + 1) {
        out.push({ button: `${(button.getAttribute('aria-label') ?? button.textContent.trim()).slice(0, 40)} (spills out)`, dx: Math.round(box.right - r.right), dy: Math.round(box.bottom - r.bottom) })
        continue
      }
      // Content as wide as the button (a cut-off label) can't be centred by its own box: skip.
      if (box.right - box.left > inner.right - inner.left + 1) continue
      if (Math.abs(dx) > tol || Math.abs(dy) > tol) {
        const name = button.getAttribute('aria-label') ?? button.textContent.trim().replace(/\s+/g, ' ')
        out.push({ button: name.slice(0, 40), dx: Math.round(dx * 10) / 10, dy: Math.round(dy * 10) / 10 })
      }
    }
    return out
  }, tolerance)
}
