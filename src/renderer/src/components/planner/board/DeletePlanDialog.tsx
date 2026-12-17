import { Dialog, DialogContent } from '@/components/ui/dialog'
import type { PlanDeleteCounts } from '../../../../../shared/planner/plan-delete'
import { DeletePlanBody } from './delete-plan-view'
import { useDeletePlan } from './use-delete-plan'

function DeletePlanContent({
  planId,
  open,
  onOpenChange,
  onDeleted
}: {
  planId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted: (counts: PlanDeleteCounts) => void
}): React.JSX.Element {
  const { view, confirm, force, cancel } = useDeletePlan(planId, open, onDeleted)
  const busy = view.phase === 'loading' || view.phase === 'deleting'
  return (
    <DialogContent
      className="sm:max-w-md"
      onInteractOutside={(event) => {
        if (busy) {
          event.preventDefault()
        }
      }}
      onEscapeKeyDown={(event) => {
        if (view.phase === 'deleting') {
          event.preventDefault()
        }
      }}
    >
      <DeletePlanBody
        planId={planId}
        view={view}
        onConfirm={confirm}
        onForce={force}
        onCancel={() => {
          cancel()
          onOpenChange(false)
        }}
      />
    </DialogContent>
  )
}

export function DeletePlanDialog({
  planId,
  open,
  onOpenChange,
  onDeleted
}: {
  planId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted: (counts: PlanDeleteCounts) => void
}): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <DeletePlanContent
          key={planId}
          planId={planId}
          open={open}
          onOpenChange={onOpenChange}
          onDeleted={onDeleted}
        />
      ) : null}
    </Dialog>
  )
}
