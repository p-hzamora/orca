import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel } from '@/components/ui/dialog-parts'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { useTranslate } from '@/i18n/use-translate'

type SharedChangeDialogProps = {
  open: boolean
  /** Says what is shared, and by how many. */
  body: string
  /** Every workflow the change would reach. */
  workflows: readonly string[]
  /** The workflows that can take the change alone, on a copy of their own. */
  alone: readonly string[]
  onOpenChange: (open: boolean) => void
  onAll: () => void
  onOnly: (workflow: string) => void
  /** Without it, the change cannot be saved as a new version here. */
  onVersion?: () => void
}

function ChoiceRow({
  value,
  title,
  note
}: {
  value: string
  title: string
  note: string
}): React.JSX.Element {
  const id = useId()
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start gap-2.5 rounded-md px-2.5 py-2 transition-colors hover:bg-accent/60 has-[[data-state=checked]]:bg-accent"
    >
      <RadioGroupItem id={id} value={value} className="mt-0.5" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium" title={title}>
          {title}
        </span>
        <span className="text-xs break-words text-muted-foreground">{note}</span>
      </span>
    </label>
  )
}

/** Mounted with the dialog, so each question starts on "Every workflow". */
function SharedChangeChoice({
  body,
  workflows,
  alone,
  onAll,
  onOnly,
  onVersion
}: Omit<SharedChangeDialogProps, 'open' | 'onOpenChange'>): React.JSX.Element {
  const t = useTranslate()
  const [choice, setChoice] = useState('all')
  const title = t('planner.sharedChange.title', 'Where should this change apply?')
  const save = (): void => {
    const only = alone.find((name) => choice === `only:${name}`)
    if (only !== undefined) {
      onOnly(only)
    } else if (choice === 'version') {
      onVersion?.()
    } else {
      onAll()
    }
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{body}</DialogDescription>
      </DialogHeader>
      <div className="scrollbar-sleek -mx-2.5 max-h-72 overflow-y-auto">
        <RadioGroup layout="rows" value={choice} onValueChange={setChoice} aria-label={title}>
          <ChoiceRow
            value="all"
            title={t('planner.sharedChange.all', 'Every workflow')}
            note={workflows.join(', ')}
          />
          {alone.map((name) => (
            <ChoiceRow
              key={name}
              value={`only:${name}`}
              title={t('planner.sharedChange.only', 'Only {{value0}}', { value0: name })}
              note={t('planner.sharedChange.onlyNote', 'It gets its own copy.')}
            />
          ))}
          {onVersion ? (
            <ChoiceRow
              value="version"
              title={t('planner.sharedChange.none', 'None of them')}
              note={t(
                'planner.sharedChange.noneNote',
                'Save a new version; they stay on the one they use.'
              )}
            />
          ) : null}
        </RadioGroup>
      </div>
      <DialogFooter>
        <DialogCancel />
        <Button type="button" size="sm" onClick={save}>
          {choice === 'all'
            ? t('planner.sharedChange.updateAll', 'Update all {{value0}}', {
                value0: workflows.length
              })
            : t('planner.sharedChange.save', 'Save')}
        </Button>
      </DialogFooter>
    </>
  )
}

/** Asked when a save would change a step or workflow that several workflows use. */
export function SharedChangeDialog({
  open,
  onOpenChange,
  ...choice
}: SharedChangeDialogProps): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <SharedChangeChoice {...choice} />
      </DialogContent>
    </Dialog>
  )
}
