/** IPC handlers of the planner feature: the allow-listed CLI channel, settings, catalog, layouts and the Orca bridge. */
import { ipcMain } from 'electron'
import { PLANNER_CHANNELS } from '#shared/planner/planner-channels'
import type {
  PlannerInfo,
  PlannerRunReply,
  PlannerSettings
} from '#shared/planner/planner-channels'
import type { CoordinatorClose, OrcaTarget, TargetConfig } from '#shared/planner/planner-ports'
import type { Catalog } from '#shared/planner/planner-types'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { checkCliRequest } from '#shared/planner/cli-allow-list'
import { isRecord, isStringList, parseExecuteModels } from '#shared/planner/planner-guards'
import { readPlannerAttachment, savePlannerAttachment } from './planner-attachments'
import { readCatalog } from './planner-catalog'
import path from 'node:path'
import { runPlannerCli, readPlannerInfo, readPlannerStorePath } from './planner-cli'
import {
  isValidTargetValue,
  readOrcaTargetConfig,
  readPlannerSettings,
  saveOrcaTargetConfig,
  writePlannerSettings
} from './planner-config'
import { readLayouts, saveLayout, validLayoutId } from './planner-layouts'
import { listOrcaModels, startOrcaCoordinator } from './planner-orca'
import { readPlanBindings } from './planner-bindings'
import { closeOrcaCoordinators, isOrcaCoordinatorOpen, stopOrcaWorkers } from './planner-stop'
import { registerPlannerLinkModeHandler } from './planner-link-mode'
import { importPlannerStore, isStoreImportMode, pickPlannerFolder } from './planner-store'

function requireString(value: unknown, name: string): string {
  if (!isValidTargetValue(value)) {
    throw new Error(`${name} must be a non-empty single-line string.`)
  }
  return value
}

/** A task's project from the renderer: an absolute path, or undefined for none. */
function optionalProject(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined
  }
  if (typeof value !== 'string' || !path.isAbsolute(value)) {
    throw new Error('project must be an absolute path.')
  }
  return value
}

function parseTarget(value: unknown): OrcaTarget {
  const v = isRecord(value) ? value : {}
  return {
    plan: requireString(v.plan, 'plan'),
    run: typeof v.run === 'string' ? v.run : '',
    ...(v.workspace === undefined
      ? { repo: requireString(v.repo, 'repo') }
      : { workspace: requireString(v.workspace, 'workspace') }),
    model: requireString(v.model, 'model')
  }
}

function parseSettingsPatch(value: unknown): Partial<PlannerSettings> {
  if (!isRecord(value)) {
    throw new Error('Settings must be an object.')
  }
  const v = value
  const patch: Partial<PlannerSettings> = {}
  if ('cliPath' in v) {
    if (typeof v.cliPath !== 'string') {
      throw new Error('cliPath must be a string.')
    }
    patch.cliPath = v.cliPath
  }
  if ('projectFolder' in v) {
    if (v.projectFolder !== null && typeof v.projectFolder !== 'string') {
      throw new Error('projectFolder must be a string or null.')
    }
    patch.projectFolder = v.projectFolder
  }
  if ('storeFolder' in v) {
    if (
      v.storeFolder !== null &&
      (typeof v.storeFolder !== 'string' || !path.isAbsolute(v.storeFolder))
    ) {
      throw new Error('storeFolder must be an absolute path or null.')
    }
    patch.storeFolder = v.storeFolder
  }
  if ('devMode' in v) {
    if (typeof v.devMode !== 'boolean') {
      throw new Error('devMode must be a boolean.')
    }
    patch.devMode = v.devMode
  }
  if ('executeModels' in v) {
    const models = parseExecuteModels(v.executeModels)
    if (v.executeModels !== null && models === null) {
      throw new Error('executeModels must hold coordinator and worker strings.')
    }
    patch.executeModels = models
  }
  return patch
}

export function registerPlannerHandlers(runtime: OrcaRuntimeService): void {
  const C = PLANNER_CHANNELS
  const handle = (channel: string, fn: (...args: unknown[]) => unknown): void => {
    ipcMain.handle(channel, (_event, ...args) => fn(...args))
  }

  handle(C.run, async (req): Promise<PlannerRunReply> => {
    const checked = checkCliRequest(req)
    if (!checked.ok) {
      return { ok: false, error: checked.error, ms: 0 }
    }
    const { argv, files, project } = checked
    return runPlannerCli({ argv, files, project }, await readPlannerSettings())
  })
  handle(C.info, async (): Promise<PlannerInfo> => readPlannerInfo(await readPlannerSettings()))
  handle(C.catalog, (project): Promise<Catalog> => {
    // User and plugin skills need no project; the task's project only adds its own .claude ones.
    return readCatalog(optionalProject(project) ?? null)
  })
  handle(C.layouts, (id) => {
    if (!validLayoutId(id)) {
      throw new Error('Bad layout id.')
    }
    return readLayouts(id)
  })
  handle(C.layoutSave, (id, layout) => {
    if (!validLayoutId(id)) {
      throw new Error('Bad layout id.')
    }
    return saveLayout(id, layout)
  })
  handle(C.orcaModels, async (project) =>
    listOrcaModels(runtime, optionalProject(project) ?? (await readPlannerSettings()).projectFolder)
  )
  handle(C.orcaStartCoordinator, async (prompt, target, model, effort) => {
    const checkedTarget = parseTarget(target)
    const checkedModel = requireString(model, 'model')
    const checkedEffort = effort === undefined ? undefined : requireString(effort, 'effort')
    if (typeof prompt !== 'string' || prompt.trim() === '') {
      throw new Error('prompt must be a non-empty string.')
    }
    return startOrcaCoordinator(
      runtime,
      await listOrcaModels(runtime, (await readPlannerSettings()).projectFolder),
      prompt,
      checkedTarget,
      checkedModel,
      checkedEffort,
      await readPlannerStorePath()
    )
  })
  handle(C.orcaStopWorkers, (dispatchIds) => {
    if (!isStringList(dispatchIds)) {
      throw new Error('dispatchIds must be a list of strings.')
    }
    return stopOrcaWorkers(runtime, dispatchIds)
  })
  handle(C.orcaCoordinatorOpen, async (planId): Promise<boolean> => {
    const plan = requireString(planId, 'planId')
    const store = await readPlannerStorePath()
    return store !== null && isOrcaCoordinatorOpen(runtime, plan, store)
  })
  handle(C.orcaCloseCoordinators, async (planId): Promise<CoordinatorClose> => {
    const plan = requireString(planId, 'planId')
    const store = await readPlannerStorePath()
    return store === null ? 'unknown' : closeOrcaCoordinators(runtime, plan, store)
  })
  handle(C.orcaConfigRead, (project): Promise<TargetConfig> =>
    readOrcaTargetConfig(optionalProject(project))
  )
  handle(C.orcaConfigSave, (v, project) => {
    const value = isRecord(v) ? v : {}
    return saveOrcaTargetConfig(
      {
        repo: requireString(value.repo, 'repo'),
        model: requireString(value.model, 'model')
      },
      optionalProject(project)
    )
  })
  handle(C.planBindings, async () => readPlanBindings(await readPlannerStorePath()))
  handle(C.pickFolder, () => pickPlannerFolder())
  handle(C.storeImport, async (req) => {
    const v = isRecord(req) ? req : {}
    if ((v.from !== null && typeof v.from !== 'string') || !isStoreImportMode(v.mode)) {
      throw new Error('Bad store import request.')
    }
    return importPlannerStore({ from: v.from, mode: v.mode }, await readPlannerSettings())
  })
  registerPlannerLinkModeHandler({
    getProjectFolder: async () => (await readPlannerSettings()).projectFolder
  })
  handle(C.saveAttachment, (bytes) => savePlannerAttachment(bytes))
  handle(C.readAttachment, (file) => readPlannerAttachment(file))
  handle(C.settingsGet, () => readPlannerSettings())
  handle(C.settingsSet, (patch) => writePlannerSettings(parseSettingsPatch(patch)))
}
