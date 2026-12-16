import type { GroupRefusal } from '../domain/group-types'

type Translate = (key: string, fallback: string) => string

/** The sentence for a refusal, shown as the menu item's reason and in the dialog. */
export function refusalText(t: Translate, reason: GroupRefusal): string {
  switch (reason) {
    case 'empty':
      return t('planner.workflows.group.refusal.empty', 'Select at least one step.')
    case 'contains-start-end':
      return t(
        'planner.workflows.group.refusal.terminal',
        'Start and End cannot move into a workflow.'
      )
    case 'not-connected':
      return t(
        'planner.workflows.group.refusal.notConnected',
        'The selected steps are not connected.'
      )
    case 'crosses-loop':
      return t('planner.workflows.group.refusal.loop', 'A loop crosses the selection.')
    case 'ambiguous-branch':
      return t(
        'planner.workflows.group.refusal.branch',
        'A decision branch leaves the selection to more than one step.'
      )
    case 'id-invalid':
      return t(
        'planner.workflows.group.refusal.idInvalid',
        'Use lowercase letters, digits and hyphens, starting with a letter.'
      )
    case 'id-taken':
      return t('planner.workflows.group.refusal.idTaken', 'A workflow with this ID already exists.')
  }
}
