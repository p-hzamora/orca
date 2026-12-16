import React, { useId } from 'react'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { SwitchIndicator } from '@/components/ui/switch'
import { useTranslate } from '@/i18n/use-translate'
import type { PlannerHandoffControl } from './use-planner-handoff'

/** The plan the new workspace coordinates: its name and HITL; it lives in the selected project. */
export function PlannerProgramFields({
  program
}: {
  program: PlannerHandoffControl['program']
}): React.JSX.Element {
  const t = useTranslate()
  const ids = { name: useId(), problem: useId(), request: useId() }
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-md border border-border p-3 text-xs">
      {program.request ? (
        <>
          <label htmlFor={ids.request} className="self-start pt-1.5 text-muted-foreground">
            {t('components.newWorkspace.plannerHandoff.request', 'Request')}
          </label>
          <Textarea
            id={ids.request}
            value={program.request.value}
            onChange={(e) => program.request?.onChange(e.target.value)}
            placeholder={t(
              'components.newWorkspace.plannerHandoff.requestPlaceholder',
              'What should the plan deliver? Goals, constraints, anything the agent should know.'
            )}
            rows={3}
            autoFocus
            className="max-h-40 min-h-16"
          />
        </>
      ) : null}
      <label htmlFor={ids.name} className="text-muted-foreground">
        {t('components.newWorkspace.plannerHandoff.planName', 'Plan')}
      </label>
      <div className="flex min-w-0 flex-col gap-1">
        <Input
          id={ids.name}
          density="compact"
          variant="code"
          value={program.id}
          onChange={(e) => program.onIdChange(e.target.value)}
          aria-invalid={program.idProblem !== null}
          aria-describedby={program.idProblem ? ids.problem : undefined}
          autoComplete="off"
          spellCheck={false}
        />
        {program.idProblem ? (
          <p id={ids.problem} className="text-2xs text-destructive">
            {program.idProblem}
          </p>
        ) : null}
      </div>
      <span />
      <button
        type="button"
        role="switch"
        aria-checked={program.hitl}
        onClick={() => program.onHitlChange(!program.hitl)}
        className="group flex w-fit cursor-pointer items-center gap-2 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <SwitchIndicator checked={program.hitl} />
        <span className="text-muted-foreground transition-colors group-hover:text-foreground">
          {t(
            'components.newWorkspace.plannerHandoff.hitl',
            'Ask me before approvals and decisions'
          )}
        </span>
      </button>
      <span />
      <p className="text-2xs break-all text-muted-foreground">
        {t(
          'components.newWorkspace.plannerHandoff.storeHint',
          'Saved in {{value0}}/.orca-planner; the Planner board switches to this project.',
          { value0: program.folder }
        )}
      </p>
    </div>
  )
}
