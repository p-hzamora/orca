/** Outbound ports of the planner flows, type-only. The renderer adapters in `components/planner/lib` implement them. */
import type { FileEntry, PlanEvent } from './planner-types'

/** `model` is the worker model; the coordinator model travels on its own. `run` is empty until the coordinator creates its own Run. */
export type OrcaTarget = {
  readonly run: string
  readonly repo: string
  readonly model: string
  readonly effort?: string
}
export type ExecuteModels = {
  readonly coordinator: string
  readonly worker: string
  /** The worker's effort for this run only; not remembered. */
  readonly effort?: string
}
export type TargetKey = 'repo' | 'model'
export type TargetConfig = { readonly repo?: string; readonly model?: string }
export type DispatchOutcome = {
  readonly task: string
  readonly status: 'dispatched' | 'failed'
  readonly message?: string
}

export type Run = <T>(
  args: string[],
  options?: { files?: Record<string, FileEntry>; quiet?: boolean }
) => Promise<T>

export type OrcaOrchestrationPort = {
  startCoordinator(prompt: string, target: OrcaTarget, coordinatorModel: string): Promise<void>
}

export type OrcaConfigPort = {
  readConfig(): Promise<TargetConfig>
  saveConfig(v: Required<TargetConfig>): Promise<void>
}

export type TargetPrompterPort = {
  /** `null` = the user cancelled. */
  askTargets(missing: TargetKey[]): Promise<(TargetConfig & { save: boolean }) | null>
}

export type ExecutePorts = {
  run: Run
  onOutcome?(o: DispatchOutcome): void
} & OrcaOrchestrationPort &
  OrcaConfigPort &
  TargetPrompterPort

export type EditPorts = { run: Run; loadEvents(id: string): Promise<PlanEvent[]> }
