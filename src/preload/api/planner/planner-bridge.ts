import { ipcRenderer } from 'electron'
import { PLANNER_CHANNELS as C } from '#shared/planner/planner-channels'
import type { PlannerApi } from './planner-api'

export const plannerApi: PlannerApi = {
  run: (req) => ipcRenderer.invoke(C.run, req),
  info: () => ipcRenderer.invoke(C.info),
  catalog: (project) => ipcRenderer.invoke(C.catalog, project),
  pickFolder: () => ipcRenderer.invoke(C.pickFolder),
  storeImport: (req) => ipcRenderer.invoke(C.storeImport, req),
  layouts: (id) => ipcRenderer.invoke(C.layouts, id),
  saveLayout: (id, layout) => ipcRenderer.invoke(C.layoutSave, id, layout),
  planBindings: () => ipcRenderer.invoke(C.planBindings),
  pickPlanFile: () => ipcRenderer.invoke(C.pickPlanFile),
  readPlanFile: (planFile) => ipcRenderer.invoke(C.readPlanFile, planFile),
  setLinkMode: (req) => ipcRenderer.invoke(C.setLinkMode, req),
  saveAttachment: (bytes) => ipcRenderer.invoke(C.saveAttachment, bytes),
  readAttachment: (path) => ipcRenderer.invoke(C.readAttachment, path),
  orca: {
    models: (project) => ipcRenderer.invoke(C.orcaModels, project),
    startCoordinator: (prompt, target, model, effort) =>
      ipcRenderer.invoke(C.orcaStartCoordinator, prompt, target, model, effort),
    stopWorkers: (dispatchIds) => ipcRenderer.invoke(C.orcaStopWorkers, dispatchIds),
    coordinatorOpen: (planId) => ipcRenderer.invoke(C.orcaCoordinatorOpen, planId),
    closeCoordinators: (planId) => ipcRenderer.invoke(C.orcaCloseCoordinators, planId),
    readConfig: (project) => ipcRenderer.invoke(C.orcaConfigRead, project),
    saveConfig: (v, project) => ipcRenderer.invoke(C.orcaConfigSave, v, project)
  },
  settings: {
    get: () => ipcRenderer.invoke(C.settingsGet),
    set: (patch) => ipcRenderer.invoke(C.settingsSet, patch)
  }
}
