import { ipcRenderer } from 'electron'
import { PLANNER_CHANNELS as C } from '../../../shared/planner/planner-channels'
import type { PlannerApi } from './planner-api'

export const plannerApi: PlannerApi = {
  run: (req) => ipcRenderer.invoke(C.run, req),
  info: () => ipcRenderer.invoke(C.info),
  catalog: () => ipcRenderer.invoke(C.catalog),
  layouts: (id) => ipcRenderer.invoke(C.layouts, id),
  saveLayout: (id, layout) => ipcRenderer.invoke(C.layoutSave, id, layout),
  planBindings: () => ipcRenderer.invoke(C.planBindings),
  pickPlanFile: () => ipcRenderer.invoke(C.pickPlanFile),
  readPlanFile: (planFile) => ipcRenderer.invoke(C.readPlanFile, planFile),
  setLinkMode: (req) => ipcRenderer.invoke(C.setLinkMode, req),
  saveAttachment: (bytes) => ipcRenderer.invoke(C.saveAttachment, bytes),
  readAttachment: (path) => ipcRenderer.invoke(C.readAttachment, path),
  orca: {
    models: () => ipcRenderer.invoke(C.orcaModels),
    startCoordinator: (prompt, target, model) =>
      ipcRenderer.invoke(C.orcaStartCoordinator, prompt, target, model),
    readConfig: () => ipcRenderer.invoke(C.orcaConfigRead),
    saveConfig: (v) => ipcRenderer.invoke(C.orcaConfigSave, v)
  },
  settings: {
    get: () => ipcRenderer.invoke(C.settingsGet),
    set: (patch) => ipcRenderer.invoke(C.settingsSet, patch)
  }
}
