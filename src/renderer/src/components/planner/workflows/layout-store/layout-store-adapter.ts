import { errorMessage } from '#shared/errors/error-message'
import { toastError } from '../../lib/toasts'
import { createLayoutStore, type LayoutPort, type LayoutStore } from './layout-store'

export const layoutPort: LayoutPort = {
  read: (id) => window.api.planner.layouts(id),
  write: (id, layout) => window.api.planner.saveLayout(id, layout)
}

let warned = false

/** The one store the editor uses; a failed write warns once per session and never blocks editing. */
export const appLayoutStore: LayoutStore = createLayoutStore(layoutPort, {
  onWriteError: (error) => {
    if (warned) {
      return
    }
    warned = true
    toastError({ code: 'layout', message: errorMessage(error) })
  }
})
