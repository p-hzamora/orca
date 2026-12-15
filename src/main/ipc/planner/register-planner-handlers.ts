/** IPC handlers of the planner feature: the allow-listed CLI channel, settings, catalog, layouts and the Orca bridge. */
import { ipcMain } from 'electron'
import { PLANNER_CHANNELS } from '../../../shared/planner/planner-channels'
import type {
  PlannerInfo,
  PlannerRunReply,
  PlannerSettings
} from '../../../shared/planner/planner-channels'
import type { OrcaTarget, TargetConfig } from '../../../shared/planner/planner-ports'
import type { Catalog } from '../../../shared/planner/planner-types'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { checkCliRequest } from '../../../shared/planner/cli-allow-list'
import { readCatalog } from './planner-catalog'
import { runPlannerCli, readPlannerInfo } from './planner-cli'
import {
  isValidTargetValue,
  readOrcaTargetConfig,
  readPlannerSettings,
  saveOrcaTargetConfig,
  writePlannerSettings
} from './planner-config'
import { readLayouts, saveLayout, validLayoutId } from './planner-layouts'
import { createOrcaRun, listOrcaModels, startOrcaCoordinator } from './planner-orca'

function requireString(value: unknown, name: string): string {
  if (!isValidTargetValue(value)) {
    throw new Error(`${name} must be a non-empty single-line string.`)
  }
  return value
}

function parseTarget(value: unknown): OrcaTarget {
  const v = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  return {
    run: requireString(v.run, 'run'),
    repo: requireString(v.repo, 'repo'),
    model: requireString(v.model, 'model')
  }
}

function parseSettingsPatch(value: unknown): Partial<PlannerSettings> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Settings must be an object.')
  }
  const v = value as Record<string, unknown>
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
  if ('devMode' in v) {
    if (typeof v.devMode !== 'boolean') {
      throw new Error('devMode must be a boolean.')
    }
    patch.devMode = v.devMode
  }
  if ('executeModels' in v) {
    const m = v.executeModels as { coordinator?: unknown; worker?: unknown } | null
    if (m !== null && (typeof m?.coordinator !== 'string' || typeof m?.worker !== 'string')) {
      throw new Error('executeModels must hold coordinator and worker strings.')
    }
    patch.executeModels =
      m === null ? null : { coordinator: m.coordinator as string, worker: m.worker as string }
  }
  return patch
}

export function registerPlannerHandlers(runtime: OrcaRuntimeService): void {
  const C = PLANNER_CHANNELS
  const handle = (channel: string, fn: (...args: unknown[]) => unknown): void => {
    ipcMain.removeHandler(channel)
    ipcMain.handle(channel, (_event, ...args) => fn(...args))
  }

  handle(C.run, async (req): Promise<PlannerRunReply> => {
    const checked = checkCliRequest(req)
    if (!checked.ok) {
      return { ok: false, error: checked.error, ms: 0 }
    }
    return runPlannerCli({ argv: checked.argv, files: checked.files }, await readPlannerSettings())
  })
  handle(C.info, async (): Promise<PlannerInfo> => readPlannerInfo(await readPlannerSettings()))
  handle(C.catalog, async (): Promise<Catalog> => {
    const { projectFolder } = await readPlannerSettings()
    return projectFolder ? readCatalog(projectFolder) : { skills: [], agents: [] }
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
  handle(C.orcaModels, () => listOrcaModels(runtime))
  handle(C.orcaCreateRun, (objective) => {
    if (typeof objective !== 'string' || objective.trim() === '' || objective.startsWith('-')) {
      throw new Error('objective must be a non-empty string.')
    }
    return createOrcaRun(runtime, objective)
  })
  handle(C.orcaStartCoordinator, async (prompt, target, model) => {
    const checkedTarget = parseTarget(target)
    const checkedModel = requireString(model, 'model')
    if (typeof prompt !== 'string' || prompt.trim() === '') {
      throw new Error('prompt must be a non-empty string.')
    }
    return startOrcaCoordinator(
      runtime,
      await listOrcaModels(runtime),
      prompt,
      checkedTarget,
      checkedModel
    )
  })
  handle(C.orcaConfigRead, (): Promise<TargetConfig> => readOrcaTargetConfig())
  handle(C.orcaConfigSave, (v) => {
    const value = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
    return saveOrcaTargetConfig({
      repo: requireString(value.repo, 'repo'),
      model: requireString(value.model, 'model')
    })
  })
  handle(C.settingsGet, () => readPlannerSettings())
  handle(C.settingsSet, (patch) => writePlannerSettings(parseSettingsPatch(patch)))
}
