/** The Execute dialog's last model choice, remembered in Orca's planner settings (one global choice, not per plan). */
import type { ExecuteModels } from '../../../../../shared/planner/planner-ports'

export const DEFAULT_MODELS: ExecuteModels = {
  coordinator: 'claude-opus-5-5',
  worker: 'claude-sonnet-5-5'
}

export async function loadModels(): Promise<ExecuteModels> {
  try {
    const { executeModels } = await window.api.planner.settings.get()
    return executeModels ?? DEFAULT_MODELS
  } catch {
    return DEFAULT_MODELS
  }
}

export async function saveModels(models: ExecuteModels): Promise<void> {
  try {
    await window.api.planner.settings.set({ executeModels: models })
  } catch {
    // The choice just is not remembered.
  }
}
