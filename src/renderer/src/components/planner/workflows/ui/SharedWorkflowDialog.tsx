import { useTranslate } from '@/i18n/use-translate'
import type { NestingWorkflow } from '../../domain/step-users'
import { SharedChangeDialog } from '../../ui/SharedChangeDialog'

/** Asked when a save would change a workflow that several others run as a node. */
export function SharedWorkflowDialog({
  open,
  workflowId,
  nesting,
  onOpenChange,
  onAll,
  onOnly,
  onVersion
}: {
  open: boolean
  workflowId: string
  nesting: readonly NestingWorkflow[]
  onOpenChange: (open: boolean) => void
  onAll: () => void
  onOnly: (outer: { id: string; version: number }) => void
  onVersion: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <SharedChangeDialog
      open={open}
      body={t('planner.workflows.shared.body', '{{value0}} is used inside {{value1}} workflows.', {
        value0: workflowId,
        value1: nesting.length
      })}
      workflows={nesting.map(({ name }) => name)}
      alone={nesting.filter(({ version }) => version !== null).map(({ name }) => name)}
      onOpenChange={onOpenChange}
      onAll={onAll}
      onOnly={(name) => {
        const version = nesting.find((outer) => outer.name === name)?.version
        if (typeof version === 'number') {
          onOnly({ id: name, version })
        }
      }}
      onVersion={onVersion}
    />
  )
}
