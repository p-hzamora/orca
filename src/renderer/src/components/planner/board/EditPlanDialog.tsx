import { Dialog, DialogContent } from '@/components/ui/dialog'
import type { PlanEditResult } from '#shared/planner/plan-edit'
import type { PlanSummary } from '#shared/planner/plan-list'
import { planEditState } from './edit-plan-flow'
import { EditPlanBody } from './edit-plan-view'
import type { PlanCard } from './plan-board'
import { useEditPlan } from './use-edit-plan'

type EditPlanProps = {
  plan: PlanSummary
  cards: readonly PlanCard[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: (result: PlanEditResult) => void
}

function EditPlanContent({
  plan,
  cards,
  onOpenChange,
  onSaved
}: Omit<EditPlanProps, 'open'>): React.JSX.Element {
  const { view, draft, setName, setDescription, setHitl, setAgents, submit } = useEditPlan(plan, {
    onSaved: (result) => {
      onSaved(result)
      onOpenChange(false)
    },
    onRefused: () => {},
    onNoChange: () => onOpenChange(false)
  })
  return (
    <DialogContent className="sm:max-w-lg" busy={view.phase === 'saving'}>
      <EditPlanBody
        planId={plan.plan_id}
        draft={draft}
        view={view}
        state={planEditState(plan, cards)}
        onName={setName}
        onDescription={setDescription}
        onHitl={setHitl}
        onAgents={setAgents}
        onSubmit={submit}
      />
    </DialogContent>
  )
}

/** The draft starts from the plan each time the dialog opens (the body mounts only while open). */
export function EditPlanDialog({
  plan,
  cards,
  open,
  onOpenChange,
  onSaved
}: EditPlanProps): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <EditPlanContent
          key={plan.plan_id}
          plan={plan}
          cards={cards}
          onOpenChange={onOpenChange}
          onSaved={onSaved}
        />
      ) : null}
    </Dialog>
  )
}
