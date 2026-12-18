import { lazy, Suspense, useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { LinkMode } from '../../../../../shared/planner/plan-link-mode'
import { PlanGraphBoundary } from '../ui/PlanGraphBoundary'
import { PlanLinksTable } from './PlanLinksTable'
import { PlanTaskList } from './PlanTaskList'
import { useLinkModeEdit, usePlanView, type PlanViewSource } from './use-plan-view'

const PlanGraph = lazy(() => import('../ui/PlanGraph'))

function Heading({
  id,
  planId
}: {
  readonly id: string
  readonly planId: string | null
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <h3 id={id} className="text-sm font-semibold">
      {planId === null
        ? t('planner.planView.title', 'Plan')
        : t('planner.planView.titleWithId', 'Plan {{value0}}', { value0: planId })}
    </h3>
  )
}

/** A plan as its tasks and the links between them; a compiled plan is read-only. */
export function PlanView({ source }: { readonly source: PlanViewSource }): React.JSX.Element {
  const t = useTranslate()
  const headingId = useId()
  const { state, reload } = usePlanView(source)
  const ready = state.status === 'ready' ? state.plan : null
  const { edit, setMode } = useLinkModeEdit({
    planFile: ready?.planFile ?? null,
    sealed: ready?.sealed ?? true,
    onChanged: reload
  })
  const [saved, setSaved] = useState<string | null>(null)

  const change = (from: string, to: string, mode: LinkMode): void => {
    setSaved(null)
    void setMode(from, to, mode).then((ok) =>
      setSaved(
        ok
          ? t(
              'planner.planView.modeSaved',
              'Mode of link {{value0}} to {{value1}} set to {{value2}}',
              { value0: from, value1: to, value2: mode }
            )
          : null
      )
    )
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 @container"
      aria-busy={state.status === 'loading'}
    >
      <Heading
        id={headingId}
        planId={ready?.planId ?? (source.kind === 'sealed' ? source.planId : null)}
      />
      <p role="status" className="text-xs text-muted-foreground empty:hidden">
        {state.status === 'loading' ? t('planner.planView.loading', 'Loading plan') : ''}
      </p>
      {state.status === 'error' ? (
        <div role="alert" className="flex flex-col gap-1 text-xs">
          <p className="text-destructive">{state.error.message}</p>
          {'next_steps' in state.error
            ? state.error.next_steps?.map((step) => <p key={step}>{step}</p>)
            : null}
          <Button size="sm" variant="outline" className="self-start" onClick={() => void reload()}>
            {t('planner.planView.retry', 'Try again')}
          </Button>
        </div>
      ) : null}
      {state.status === 'empty' ? (
        <p className="text-xs text-muted-foreground">
          {t('planner.planView.empty', 'This plan has no tasks yet')}
        </p>
      ) : null}
      {ready ? (
        <div className="grid gap-3 @2xl:grid-cols-2">
          <PlanGraphBoundary
            fallback={
              <p className="text-xs text-muted-foreground">
                {t(
                  'planner.planView.graphFailed',
                  'The graph could not load; the links table lists every link'
                )}
              </p>
            }
          >
            <Suspense
              fallback={
                <div aria-hidden="true" className="h-56 w-full animate-pulse rounded-md bg-muted" />
              }
            >
              <PlanGraph view={ready.view} />
            </Suspense>
          </PlanGraphBoundary>
          <PlanTaskList tasks={ready.tasks} />
          <div className="@2xl:col-span-2">
            <PlanLinksTable
              links={ready.links}
              editable={ready.planFile !== null && !ready.sealed}
              pending={edit.pending}
              error={edit.error}
              saved={edit.error === null ? saved : null}
              sealedReason={
                ready.sealed ? t('planner.planView.sealedReason', 'Plan is sealed') : null
              }
              onModeChange={change}
            />
          </div>
        </div>
      ) : null}
    </section>
  )
}
