import { Button } from '@/components/ui/button'
import { useId } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { OptionSelect } from '../agents/OptionSelect'
import { projectLabel } from '../lib/project-label'
import type { ProjectChoice } from '../lib/use-project-choices'

/** A task's project: a known local repo or folder, or one picked with the native folder dialog. */
export function ProjectSelect({
  value,
  onChange,
  onChooseFolder,
  choices,
  extra,
  disabled,
  disabledReason,
  id
}: {
  /** Controlled value; '' means no project. */
  value: string
  onChange: (path: string) => void
  /** Called when the user chooses "Choose a folder...". Parent runs the picker. */
  onChooseFolder: () => void
  choices: readonly ProjectChoice[]
  /** A picked folder not in `choices`, shown as an extra option. */
  extra?: string
  disabled?: boolean
  /** Visible reason when `disabled`; linked by aria-describedby. */
  disabledReason?: string
  id?: string
}): React.JSX.Element {
  const t = useTranslate()
  const reasonId = useId()
  const showReason = Boolean(disabled && disabledReason)
  const options = [
    ...choices.map((c) => ({ value: c.path, label: c.label })),
    ...[extra, value]
      .filter((p): p is string => p !== undefined && p !== '')
      .filter((p, i, all) => all.indexOf(p) === i && !choices.some((c) => c.path === p))
      .map((p) => ({ value: p, label: projectLabel(p) }))
  ]
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        {options.length === 0 ? (
          <span id={id} className="text-sm text-muted-foreground">
            {t('planner.project.none', 'No project')}
          </span>
        ) : (
          <OptionSelect
            id={id}
            aria-label={t('planner.project.label', 'Project')}
            aria-describedby={showReason ? reasonId : undefined}
            value={value === '' ? null : value}
            choices={options}
            emptyLabel={t('planner.project.none', 'No project')}
            disabled={disabled}
            onChange={(next) => onChange(next ?? '')}
          />
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={onChooseFolder}
        >
          {t('planner.project.choose', 'Choose a folder...')}
        </Button>
      </div>
      <p id={reasonId} className="text-xs text-muted-foreground">
        {showReason
          ? disabledReason
          : t(
              'planner.project.localOnly',
              'Projects are folders on this computer. The Planner runs on this computer only.'
            )}
      </p>
    </div>
  )
}
