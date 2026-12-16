import React, { useId } from 'react'
import { FolderOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SwitchIndicator } from '@/components/ui/switch'
import { useTranslate } from '@/i18n/use-translate'
import type { PlannerHandoffControl } from './use-planner-handoff'

/** The plan the new workspace coordinates: its name, the folder whose store holds it, and HITL. */
export function PlannerProgramFields({
  program
}: {
  program: PlannerHandoffControl['program']
}): React.JSX.Element {
  const t = useTranslate()
  const ids = { name: useId(), folder: useId(), problem: useId() }
  const browse = async (): Promise<void> => {
    const picked = await window.api?.repos?.pickFolder().catch(() => null)
    if (picked) {
      program.onFolderChange(picked)
    }
  }
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-md border border-border p-3 text-xs">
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
      <label htmlFor={ids.folder} className="text-muted-foreground">
        {t('components.newWorkspace.plannerHandoff.folder', 'Project folder')}
      </label>
      <div className="flex min-w-0 items-center gap-1.5">
        <Input
          id={ids.folder}
          density="compact"
          variant="code"
          value={program.folder}
          onChange={(e) => program.onFolderChange(e.target.value)}
          placeholder={t(
            'components.newWorkspace.plannerHandoff.folderPlaceholder',
            '/path/to/project'
          )}
          autoComplete="off"
          spellCheck={false}
        />
        <Button
          type="button"
          variant="outline"
          size="icon-toolbar"
          aria-label={t('components.newWorkspace.plannerHandoff.browse', 'Choose folder')}
          onClick={() => void browse()}
        >
          <FolderOpen aria-hidden />
        </Button>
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
      <p className="text-2xs text-muted-foreground">
        {t(
          'components.newWorkspace.plannerHandoff.folderHint',
          'The Planner board shows plans from this folder; choosing another one switches the board to it.'
        )}
      </p>
    </div>
  )
}
