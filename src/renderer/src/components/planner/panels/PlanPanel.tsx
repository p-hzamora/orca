import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import { usePlannerInfo } from '../usePlannerInfo'
import { PlanView } from '../plan-view'
import type { PlanViewSource } from '../plan-view/use-plan-view'

/** Opens a plan as its tasks and links: a compiled plan by id, or an uncompiled plan file by path. */
export function PlanPanel({
  defaultPlanId
}: {
  readonly defaultPlanId: string
}): React.JSX.Element {
  const t = useTranslate()
  const idField = useId()
  const fileField = useId()
  const remoteReasonId = useId()
  const { info } = usePlannerInfo()
  const [planId, setPlanId] = useState(defaultPlanId)
  const [filePath, setFilePath] = useState('')
  const [source, setSource] = useState<PlanViewSource | null>(null)
  const local = info?.reason !== 'remote'

  const pickFile = async (): Promise<void> => {
    const picked = await window.api.planner.pickPlanFile()
    if (picked !== null) {
      setFilePath(picked)
      setSource({ kind: 'file', planFile: picked })
    }
  }

  return (
    <details className="border-b border-border px-(--rail-page-gutter) py-2">
      <summary className="cursor-pointer text-xs font-medium">
        {t('planner.planView.open', 'Links and plan files')}
      </summary>
      <div className="flex flex-col gap-3 pt-2">
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor={idField} variant="settings">
              {t('planner.planView.planId', 'Plan ID')}
            </Label>
            <Input
              id={idField}
              value={planId}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => setPlanId(e.target.value)}
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={planId.trim() === ''}
            onClick={() => setSource({ kind: 'sealed', planId: planId.trim() })}
          >
            {t('planner.planView.show', 'Show plan')}
          </Button>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor={fileField} variant="settings">
              {t('planner.planView.planFilePath', 'Plan file path')}
            </Label>
            <Input
              id={fileField}
              value={filePath}
              disabled={!local}
              aria-describedby={local ? undefined : remoteReasonId}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => setFilePath(e.target.value)}
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={!local || filePath.trim() === ''}
            onClick={() => setSource({ kind: 'file', planFile: filePath.trim() })}
          >
            {t('planner.planView.openFile', 'Open plan file')}
          </Button>
          {local ? (
            <Button size="sm" variant="outline" onClick={() => void pickFile()}>
              {t('planner.planView.chooseFile', 'Choose file')}
            </Button>
          ) : null}
        </div>
        {local ? null : (
          <p id={remoteReasonId} className="text-xs text-muted-foreground">
            {t(
              'planner.planView.remoteFile',
              'Plan files and link modes can only be opened and edited on this machine, not on a remote host.'
            )}
          </p>
        )}
        {source ? (
          <PlanView
            key={source.kind === 'sealed' ? `sealed:${source.planId}` : `file:${source.planFile}`}
            source={source}
          />
        ) : null}
      </div>
    </details>
  )
}
