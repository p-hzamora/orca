/** IPC contract of the planner feature, shared by main, preload and renderer. */
import type { Catalog, CliError, FileEntry } from './planner-types'
import type { ReadPlanFileReply, SetLinkModeReply, SetLinkModeRequest } from './plan-link-mode'
import type { ExecuteModels, OrcaTarget, TargetConfig } from './planner-ports'

export const PLANNER_CHANNELS = {
  run: 'planner:run',
  info: 'planner:info',
  catalog: 'planner:catalog',
  layouts: 'planner:layouts',
  layoutSave: 'planner:layout-save',
  orcaModels: 'planner:orca-models',
  orcaStartCoordinator: 'planner:orca-start-coordinator',
  orcaConfigRead: 'planner:orca-config-read',
  orcaConfigSave: 'planner:orca-config-save',
  planBindings: 'planner:plan-bindings',
  readPlanFile: 'planner:read-plan-file',
  setLinkMode: 'planner:set-link-mode',
  pickPlanFile: 'planner:pick-plan-file',
  saveAttachment: 'planner:save-attachment',
  readAttachment: 'planner:read-attachment',
  settingsGet: 'planner:settings-get',
  settingsSet: 'planner:settings-set'
} as const

export type PlannerRunRequest = { argv: string[]; files?: Record<string, FileEntry> }

export type PlannerRunReply =
  | { ok: true; value: unknown; ms: number }
  | { ok: false; error: CliError; ms: number }

export type PlannerInfo = {
  available: boolean
  version: string | null
  storePath: string | null
  reason?: 'missing' | 'failed' | 'remote'
  /** How to fix a missing launcher, shown as-is. */
  guidance?: string
  cliPath: string
  projectFolder: string | null
}

export type PlannerSettings = {
  cliPath: string
  projectFolder: string | null
  devMode: boolean
  executeModels: ExecuteModels | null
}

/** An orca-planner plan bound to the Orca workspace that coordinates it. */
export type PlanBinding = { plan: string; worktree: string }

export type OrcaModelEntry = { id: string; label: string; efforts: string[] }
export type OrcaModels = { agents: { id: string; models: OrcaModelEntry[] }[] }

export const DEFAULT_PLANNER_CLI_PATH = 'orca-planner'

export type PlannerApiShape = {
  run(req: PlannerRunRequest): Promise<PlannerRunReply>
  info(): Promise<PlannerInfo>
  catalog(): Promise<Catalog>
  layouts(id: string): Promise<unknown>
  saveLayout(id: string, layout: unknown): Promise<void>
  planBindings(): Promise<PlanBinding[]>
  pickPlanFile(): Promise<string | null>
  saveAttachment(bytes: Uint8Array): Promise<string>
  readAttachment(path: string): Promise<string | null>
  readPlanFile(planFile: string): Promise<ReadPlanFileReply>
  setLinkMode(req: SetLinkModeRequest): Promise<SetLinkModeReply>
  orca: {
    models(): Promise<OrcaModels>
    startCoordinator(prompt: string, target: OrcaTarget, model: string): Promise<void>
    readConfig(): Promise<TargetConfig>
    saveConfig(v: Required<TargetConfig>): Promise<void>
  }
  settings: {
    get(): Promise<PlannerSettings>
    set(patch: Partial<PlannerSettings>): Promise<PlannerSettings>
  }
}
