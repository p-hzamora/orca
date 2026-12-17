import type {
  StepDefinitionEntry,
  WorkflowShow
} from '../../../../../../../shared/planner/planner-types'
import type { Draft } from '../../model/model'
import type { Issue, Scope } from '../../model/workflow-actions'

export type GroupSelection = { source: string; nodeIds: string[] }
export type GroupRefusal =
  | 'empty'
  | 'contains-start-end'
  | 'not-connected'
  | 'crosses-loop'
  | 'ambiguous-branch'
  | 'id-invalid'
  | 'id-taken'
export type GroupPreview =
  | {
      ok: true
      movedSteps: string[]
      rewiredEdges: { from: string; to: string }[]
      inputs: string[]
      outputs: string[]
      suggestedId: string
    }
  | { ok: false; reason: GroupRefusal; detail?: string }
export type GroupCatalog = { steps: StepDefinitionEntry[]; workflows: WorkflowShow[] }
export type GroupRequest = { selection: GroupSelection; newId: string; scope: Scope }
export type GroupResult = { newId: string; sourceDraft: Draft; subflowNodeId: string }

export type WorkflowStoreErrorCode = 'exists' | 'invalid' | 'cli' | 'restore-failed'
export class WorkflowStoreError extends Error {
  readonly code: WorkflowStoreErrorCode
  constructor(code: WorkflowStoreErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

export type WorkflowRepository = {
  create: (id: string, yaml: string, scope: Scope) => Promise<void>
  edit: (id: string, yaml: string) => Promise<void>
  remove: (id: string) => Promise<void>
  list: () => Promise<string[]>
  read: (id: string) => Promise<string>
}
export type WorkflowValidatorPort = { validate: (yaml: string) => Promise<Issue[]> }
export type PreviewGroup = (
  selection: GroupSelection,
  draft: Draft,
  catalog?: GroupCatalog
) => Promise<GroupPreview>
export type GroupIntoWorkflow = (
  request: GroupRequest,
  draft: Draft,
  catalog?: GroupCatalog
) => Promise<GroupResult>
