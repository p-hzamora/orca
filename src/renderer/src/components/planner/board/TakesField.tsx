import { useId } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { OptionSelect } from '../agents/OptionSelect'
import type { TakenOutputs } from './task-links'
import { useTaskOutputs } from './use-task-outputs'

function ProducerRow({
  link,
  disabled,
  onChange,
  onRemove
}: {
  link: TakenOutputs
  disabled: boolean
  onChange: (outputs: readonly string[]) => void
  onRemove: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const { outputs, error } = useTaskOutputs(link.task)
  // The saved outputs show at once, and stay even when the task no longer declares them.
  const names = [...new Set([...(outputs ?? []), ...link.outputs])]
  return (
    <div
      role="group"
      aria-label={t('planner.board.takesOutputsOf', 'Outputs of {{value0}}', {
        value0: link.task
      })}
      className="flex flex-col gap-2 rounded-md border border-border p-2"
    >
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate font-mono text-[13px]" title={link.task}>
          {link.task}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          disabled={disabled}
          aria-label={t('planner.board.takesRemove', 'Take nothing from {{value0}}', {
            value0: link.task
          })}
          onClick={onRemove}
        >
          <X aria-hidden />
        </Button>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {names.map((name) => (
          <div key={name} className="flex min-w-0 items-center gap-2">
            <Checkbox
              id={`${ids}-${name}`}
              checked={link.outputs.includes(name)}
              disabled={disabled}
              onCheckedChange={(checked) =>
                onChange(
                  checked === true
                    ? [...link.outputs, name]
                    : link.outputs.filter((output) => output !== name)
                )
              }
            />
            <Label htmlFor={`${ids}-${name}`} variant="settings" className="min-w-0">
              <span className="font-mono break-all">{name}</span>
            </Label>
          </div>
        ))}
        {outputs === undefined && error === undefined ? (
          <span role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
            <LoadingSpinner />
            {t('planner.board.takesReading', 'Reading outputs')}
          </span>
        ) : null}
        {outputs !== undefined && names.length === 0 ? (
          <span className="text-xs text-muted-foreground">
            {t('planner.board.takesNone', 'This task declares no outputs.')}
          </span>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-xs break-words text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Which outputs of the plan's other tasks this task takes. */
export function TakesField({
  links,
  otherTasks,
  needs,
  disabled,
  invalid,
  onChange
}: {
  links: readonly TakenOutputs[]
  otherTasks: readonly string[]
  needs: readonly string[]
  disabled: boolean
  invalid: string | undefined
  onChange: (links: readonly TakenOutputs[]) => void
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const addLabel = t('planner.board.takesAdd', 'Add a task...')
  return (
    <div role="group" aria-labelledby={`${ids}-label`} className="flex min-w-0 flex-col gap-1.5">
      <span id={`${ids}-label`} className="text-sm leading-none font-medium select-none">
        {t('planner.board.takes', 'Takes from')}
      </span>
      {needs.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          {t('planner.board.takesNeeds', 'The workflow needs {{value0}} from other tasks.', {
            value0: needs.join(', ')
          })}
        </p>
      ) : null}
      {links.map((link) => (
        <ProducerRow
          key={link.task}
          link={link}
          disabled={disabled}
          onChange={(outputs) =>
            onChange(links.map((l) => (l.task === link.task ? { ...l, outputs } : l)))
          }
          onRemove={() => onChange(links.filter((l) => l.task !== link.task))}
        />
      ))}
      {otherTasks.length > 0 ? (
        <div className="flex">
          <OptionSelect
            aria-label={addLabel}
            value={null}
            disabled={disabled}
            emptyLabel={addLabel}
            choices={otherTasks.map((id) => ({ value: id, label: id }))}
            onChange={(task) => {
              if (task !== null) {
                onChange([...links, { task, outputs: [] }])
              }
            }}
          />
        </div>
      ) : links.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {t('planner.board.takesAlone', 'The plan has no other task.')}
        </p>
      ) : null}
      {invalid ? (
        <p role="alert" className="text-xs text-destructive">
          {invalid}
        </p>
      ) : null}
    </div>
  )
}
