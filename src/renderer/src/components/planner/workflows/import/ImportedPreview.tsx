import { useId } from 'react'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import type { withBranchLabels } from './import-preview'

/** What the reader found in the image, and the ID the new workflow gets. */
export function ImportedPreview({
  done,
  id,
  idBad,
  saveError,
  onId
}: {
  done: ReturnType<typeof withBranchLabels>
  id: string
  idBad: boolean
  saveError: string | null
  onId: (id: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const idField = useId()
  return (
    <div className="grid gap-3">
      <p className="text-sm">
        {t('planner.workflows.import.found', '{{value0}} steps and {{value1}} connections found.', {
          value0: done.nodes.length,
          value1: done.edges.length
        })}
      </p>
      {done.warnings.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {done.warnings.map((w) => (
            <li key={`${w.code}-${w.node ?? ''}`}>
              <Badge variant="secondary" title={w.message}>
                {w.code}
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-1.5">
        <Label htmlFor={idField}>{t('planner.workflows.import.id', 'New workflow ID')}</Label>
        <Input
          id={idField}
          variant="code"
          autoComplete="off"
          spellCheck={false}
          value={id}
          aria-invalid={idBad}
          onChange={(e) => onId(e.target.value.toLowerCase())}
        />
      </div>
      {saveError && (
        <p role="alert" className="text-sm text-destructive">
          {saveError}
        </p>
      )}
    </div>
  )
}
