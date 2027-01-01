import { errorMessage } from '#shared/errors/error-message'
import { extract } from './extract'
import { draftYaml, toPreview } from './group-dto'
import { groupable, suggestWorkflowId, WORKFLOW_ID } from './group'
import {
  WorkflowStoreError,
  type GroupIntoWorkflow,
  type PreviewGroup,
  type WorkflowRepository,
  type WorkflowValidatorPort
} from './group-types'

function refusal(reason: string): WorkflowStoreError {
  return new WorkflowStoreError('invalid', reason)
}

export function createGroupUseCases(deps: {
  repository: WorkflowRepository
  validator: WorkflowValidatorPort
}): { preview: PreviewGroup; group: GroupIntoWorkflow } {
  const { repository, validator } = deps

  const preview: PreviewGroup = async (selection, draft, catalog) => {
    const check = groupable(draft, selection.nodeIds)
    if (!check.ok) {
      return check
    }
    const taken = await repository.list().catch(() => [])
    const suggestedId = suggestWorkflowId(draft.id, taken)
    const extraction = extract(draft, new Set(selection.nodeIds), {
      id: suggestedId,
      description: draft.description,
      catalog
    })
    return toPreview(extraction, suggestedId)
  }

  const group: GroupIntoWorkflow = async (request, draft, catalog) => {
    const { selection, newId, scope } = request
    const check = groupable(draft, selection.nodeIds)
    if (!check.ok) {
      throw refusal(check.reason)
    }
    if (!WORKFLOW_ID.test(newId) || newId === draft.id) {
      throw refusal('id-invalid')
    }
    const extraction = extract(draft, new Set(selection.nodeIds), {
      id: newId,
      description: draft.description,
      catalog
    })
    const created = draftYaml(extraction.workflow)
    const updated = draftYaml(extraction.source)

    const newIssues = await validator.validate(created)
    if (newIssues.length) {
      throw new WorkflowStoreError('invalid', newIssues[0].message)
    }
    await repository.create(newId, created, scope)

    try {
      const sourceIssues = await validator.validate(updated)
      if (sourceIssues.length) {
        throw new WorkflowStoreError('invalid', sourceIssues[0].message)
      }
      await repository.edit(draft.id, updated)
    } catch (error) {
      // The CLI edit is atomic, so undoing the create leaves the source as it was.
      try {
        await repository.remove(newId)
      } catch {
        throw new WorkflowStoreError(
          'restore-failed',
          `The new workflow "${newId}" could not be removed after the source failed to save.`
        )
      }
      if (error instanceof WorkflowStoreError) {
        throw error
      }
      throw new WorkflowStoreError('cli', errorMessage(error))
    }
    return { newId, sourceDraft: extraction.source, subflowNodeId: extraction.subflow }
  }

  return { preview, group }
}
