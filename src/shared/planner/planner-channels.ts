/** IPC contract of the planner feature, shared by main, preload and renderer. */
import type { Catalog, CliError, FileEntry } from './planner-types'
import type { ReadPlanFileReply, SetLinkModeReply, SetLinkModeRequest } from './plan-link-mode'
import type {
  CoordinatorClose,
  ExecuteModels,
  OrcaTarget,
  TargetConfig,
  WorkerStop
} from './planner-ports'

export const PLANNER_CHANNELS = {
  run: 'planner:run',
  info: 'planner:info',
  catalog: 'planner:catalog',
  layouts: 'planner:layouts',
  layoutSave: 'planner:layout-save',
  orcaModels: 'planner:orca-models',
  orcaStartCoordinator: 'planner:orca-start-coordinator',
  orcaStopWorkers: 'planner:orca-stop-workers',
  orcaCoordinatorOpen: 'planner:orca-coordinator-open',
  orcaCloseCoordinators: 'planner:orca-close-coordinators',
  orcaConfigRead: 'planner:orca-config-read',
  orcaConfigSave: 'planner:orca-config-save',
  planBindings: 'planner:plan-bindings',
  readPlanFile: 'planner:read-plan-file',
  setLinkMode: 'planner:set-link-mode',
  pickPlanFile: 'planner:pick-plan-file',
  saveAttachment: 'planner:save-attachment',
  readAttachment: 'planner:read-attachment',
  pickFolder: 'planner:pick-folder',
  storeImport: 'planner:store-import',
  settingsGet: 'planner:settings-get',
  settingsSet: 'planner:settings-set'
} as const

export type PlannerRunRequest = {
  argv: string[]
  files?: Record<string, FileEntry>
  project?: string
}

export type PlannerRunReply =
  | { ok: true; value: unknown; ms: number }
  | { ok: false; error: CliError; ms: number }

export type PlannerStoreOrigin = 'env' | 'setting' | 'default'

export type PlannerInfo = {
  available: boolean
  version: string | null
  storePath: string | null
  /** Where `storePath` comes from; `env` means the user cannot change it from the page. */
  storeOrigin: PlannerStoreOrigin
  reason?: 'missing' | 'failed' | 'remote'
  /** How to fix a missing launcher, shown as-is. */
  guidance?: string
  cliPath: string
}

export type PlannerSettings = {
  cliPath: string
  /** Legacy; read only by migration code, never sent by the renderer. */
  projectFolder: string | null
  /** Absolute path chosen in Settings; null = default. */
  storeFolder: string | null
  devMode: boolean
  executeModels: ExecuteModels | null
}

/** An orca-planner plan bound to the Orca workspace that coordinates it. */
export type PlanBinding = { plan: string; worktree: string; project?: string }

export type StoreImportMode = 'preview' | 'apply' | 'apply-skip-clashes'

export type StoreImportClash = {
  id: string
  sourceProject: string | null
  existingProject: string | null
}

export type StoreImportResult = {
  /** The folder the user picked in the native dialog, absolute. */
  from: string
  mode: StoreImportMode
  imported: number
  alreadyThere: number
  clashes: StoreImportClash[]
  /** True when mode was apply* and the store now holds the plans. */
  applied: boolean
}

export type StoreImportReply =
  | { ok: true; value: StoreImportResult }
  | { ok: false; error: CliError }

export type OrcaModelEntry = { id: string; label: string; efforts: string[] }
export type OrcaModels = { agents: { id: string; models: OrcaModelEntry[] }[] }

export const DEFAULT_PLANNER_CLI_PATH = 'orca-planner'

export type PlannerApiShape = {
  run(req: PlannerRunRequest): Promise<PlannerRunReply>
  info(): Promise<PlannerInfo>
  catalog(project?: string): Promise<Catalog>
  pickFolder(): Promise<string | null>
  storeImport(req: { from: string | null; mode: StoreImportMode }): Promise<StoreImportReply>
  layouts(id: string): Promise<unknown>
  saveLayout(id: string, layout: unknown): Promise<void>
  planBindings(): Promise<PlanBinding[]>
  pickPlanFile(): Promise<string | null>
  saveAttachment(bytes: Uint8Array): Promise<string>
  readAttachment(path: string): Promise<string | null>
  readPlanFile(planFile: string): Promise<ReadPlanFileReply>
  setLinkMode(req: SetLinkModeRequest): Promise<SetLinkModeReply>
  orca: {
    models(project?: string): Promise<OrcaModels>
    startCoordinator(
      prompt: string,
      target: OrcaTarget,
      model: string,
      effort?: string
    ): Promise<void>
    stopWorkers(dispatchIds: readonly string[]): Promise<WorkerStop[]>
    coordinatorOpen(planId: string): Promise<boolean>
    closeCoordinators(planId: string): Promise<CoordinatorClose>
    readConfig(project?: string): Promise<TargetConfig>
    saveConfig(v: Required<TargetConfig>, project?: string): Promise<void>
  }
  settings: {
    get(): Promise<PlannerSettings>
    set(patch: Partial<PlannerSettings>): Promise<PlannerSettings>
  }
}
