/** Outbound ports of the planner flows, type-only. The renderer adapters in `components/planner/lib` implement them. */
import type { FileEntry } from './planner-types'

/** `model` is the worker model; the coordinator model travels on its own. `run` is empty until the coordinator creates its own Run. */
export type OrcaTarget = {
  /** The plan it coordinates, so that the plan can be stopped later. */
  readonly plan: string
  readonly run: string
  /** Where the coordinator opens when the plan has no workspace of its own. */
  readonly repo?: string
  /** The workspace the plan is bound to: an Orca worktree ID, or an absolute path. */
  readonly workspace?: string
  readonly model: string
  readonly effort?: string
}
export type ExecuteModels = {
  readonly coordinator: string
  readonly worker: string
  /** Efforts are stored in the plan, not with the remembered models. */
  readonly coordinatorEffort?: string
  readonly effort?: string
}
export type TargetKey = 'repo' | 'model'
export type TargetConfig = { readonly repo?: string; readonly model?: string }

export type Run = <T>(
  args: string[],
  options?: { files?: Record<string, FileEntry>; quiet?: boolean }
) => Promise<T>

export type OrcaOrchestrationPort = {
  startCoordinator(
    prompt: string,
    target: OrcaTarget,
    coordinatorModel: string,
    coordinatorEffort?: string
  ): Promise<void>
}

/** `finished`: the worker ended by itself, so its result may still be waiting to be recorded. */
export type WorkerStopOutcome = 'stopped' | 'finished' | 'unconfirmed'
export type WorkerStop = {
  readonly dispatchId: string
  readonly outcome: WorkerStopOutcome
  /** Why the stop could not be confirmed. */
  readonly message?: string
}
/** `unknown`: this Orca started none for the plan, or did so before it kept track. */
export type CoordinatorClose = 'closed' | 'not-running' | 'unknown'

export type OrcaStopPort = {
  /** Whether a coordinator terminal that Orca opened for the plan is still open. */
  coordinatorOpen(planId: string): Promise<boolean>
  /** Stops each worker, and every helper under it. */
  stopWorkers(dispatchIds: readonly string[]): Promise<WorkerStop[]>
  /** Closes the coordinator terminals Orca opened for the plan and its tasks. */
  closeCoordinators(planId: string): Promise<CoordinatorClose>
}

export type OrcaConfigPort = {
  readConfig(project?: string): Promise<TargetConfig>
  saveConfig(v: Required<TargetConfig>, project?: string): Promise<void>
}

export type TargetPrompterPort = {
  /** `null` = the user cancelled. */
  askTargets(
    missing: TargetKey[],
    /** The project whose config can keep the answer; undefined when there is none. */
    project: string | undefined
  ): Promise<(TargetConfig & { save: boolean }) | null>
}

export type ExecutePorts = {
  run: Run
  /** The workspace bound to the plan, read now; null when it has none. */
  boundWorkspace(planId: string): Promise<string | null>
} & OrcaOrchestrationPort &
  Pick<OrcaStopPort, 'closeCoordinators'> &
  OrcaConfigPort &
  TargetPrompterPort
