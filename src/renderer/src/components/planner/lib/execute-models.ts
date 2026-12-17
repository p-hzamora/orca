/** The Execute dialog's last model choice, remembered in Orca's planner settings (one global choice, not per task). */
import type { ExecuteModels } from '../../../../../shared/planner/planner-ports'
import { isRecord, parseExecuteModels } from '../../../../../shared/planner/planner-guards'
import { readCache, writeCache } from './settings-cache'

export const MODELS_STORAGE_KEY = 'orca-planner-gui.execute-models'

export const DEFAULT_MODELS: ExecuteModels = {
  coordinator: 'claude-opus-5-5',
  worker: 'claude-sonnet-5-5'
}

type Store = Pick<Storage, 'getItem' | 'setItem'>

const known = (v: unknown, fallback: string): string =>
  typeof v === 'string' && v !== '' ? v : fallback

const settingsStore: Store = {
  getItem: (key) => {
    const models = readCache().executeModels
    return key === MODELS_STORAGE_KEY && models ? JSON.stringify(models) : null
  },
  setItem: (key, value) => {
    if (key === MODELS_STORAGE_KEY) {
      writeCache({ executeModels: parseExecuteModels(JSON.parse(value)) })
    }
  }
}

export function loadModels(store: Store | undefined = settingsStore): ExecuteModels {
  try {
    const raw = store?.getItem(MODELS_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    const v = isRecord(parsed) ? parsed : null
    return {
      coordinator: known(v?.coordinator, DEFAULT_MODELS.coordinator),
      worker: known(v?.worker, DEFAULT_MODELS.worker)
    }
  } catch {
    return DEFAULT_MODELS
  }
}

export function saveModels(models: ExecuteModels, store: Store | undefined = settingsStore): void {
  try {
    store?.setItem(MODELS_STORAGE_KEY, JSON.stringify(models))
  } catch {
    // The choice just is not remembered.
  }
}
