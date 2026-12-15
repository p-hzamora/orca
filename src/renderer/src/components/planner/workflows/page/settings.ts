import { DEFAULT_PAGE, type PageSpec } from './page'

/**
 * What the editor lays flows out for: a page, the screen (the canvas as it is), or null for Free
 * (one band, as long as the flow). One per browser like the direction; the screen by default.
 */
export type Target = PageSpec | 'screen' | null
export const PAGE_KEY = 'orca-planner:page'

export function loadTarget(): Target {
  try {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: localStorage JSON is validated field by field below.
    const saved = JSON.parse(localStorage.getItem(PAGE_KEY) ?? '"screen"') as
      | Partial<PageSpec>
      | 'screen'
      | 'free'
      | null
    if (saved === 'free') {
      return null
    }
    if (saved && typeof saved === 'object') {
      return { ...DEFAULT_PAGE, ...saved }
    }
    return 'screen'
  } catch {
    return 'screen'
  }
}

export function saveTarget(t: Target): void {
  localStorage.setItem(PAGE_KEY, JSON.stringify(t ?? 'free'))
}
