/** IPC contract of the planner feature, shared by main, preload and renderer. */
import type { Catalog, CliError, FileEntry } from './planner-types'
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
  programBindings: 'planner:program-bindings',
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
  cliPath: string
  projectFolder: string | null
}

export type PlannerSettings = {
  cliPath: string
  projectFolder: string | null
  devMode: boolean
  executeModels: ExecuteModels | null
}

/** An orca-planner program bound to the Orca workspace that coordinates it. */
export type ProgramBinding = { program: string; worktree: string }

export type OrcaModelEntry = { id: string; label: string; efforts: string[] }
export type OrcaModels = { agents: { id: string; models: OrcaModelEntry[] }[] }

export const DEFAULT_PLANNER_CLI_PATH = 'orca-planner'

export type PlannerApiShape = {
  run(req: PlannerRunRequest): Promise<PlannerRunReply>
  info(): Promise<PlannerInfo>
  catalog(): Promise<Catalog>
  layouts(id: string): Promise<unknown>
  saveLayout(id: string, layout: unknown): Promise<void>
  programBindings(): Promise<ProgramBinding[]>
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
