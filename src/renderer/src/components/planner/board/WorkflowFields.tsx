import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import { OptionSelect } from '../agents/OptionSelect'
import type { useWorkflowCatalog } from './use-workflow-catalog'
import type { useWorkflowChoices } from './use-workflow-choices'

/** The workflow the task is built from, and its version. */
export function WorkflowFields({
  ids,
  catalog,
  choices,
  workflowId,
  version,
  disabled = false,
  onPick
}: {
  ids: string
  catalog: ReturnType<typeof useWorkflowCatalog>
  choices: ReturnType<typeof useWorkflowChoices>
  /** Null shows the catalog's own pick. */
  workflowId: string | null
  version: number | null
  disabled?: boolean
  onPick: (workflowId: string | null, version: number | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const { list, entry, chosen } = catalog
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="flex min-w-40 flex-col gap-1.5">
        <Label htmlFor={`${ids}-workflow`}>{t('planner.new.workflow', 'Workflow')}</Label>
        <OptionSelect
          id={`${ids}-workflow`}
          value={workflowId ?? entry?.workflow.id ?? null}
          disabled={disabled}
          loading={list.data === undefined && list.error === undefined}
          emptyLabel={t('planner.new.noWorkflow', 'No workflow')}
          choices={choices}
          onChange={(next) => {
            onPick(next, null)
          }}
        />
      </div>
      <div className="flex min-w-32 flex-col gap-1.5">
        <Label htmlFor={`${ids}-version`}>{t('planner.new.version', 'Version')}</Label>
        <OptionSelect
          id={`${ids}-version`}
          value={String(version ?? entry?.workflow.version ?? '') || null}
          disabled={disabled}
          emptyLabel={t('planner.new.noVersion', 'No version')}
          choices={[...(entry?.versions ?? [])]
            .sort((a, b) => b - a)
            .map((v) => ({
              value: String(v),
              label:
                v === entry?.workflow.version
                  ? t('planner.new.versionLatest', 'v{{value0}} (latest)', { value0: v })
                  : t('planner.new.versionN', 'v{{value0}}', { value0: v })
            }))}
          onChange={(next) => {
            onPick(workflowId ?? entry?.workflow.id ?? null, next === null ? null : Number(next))
          }}
        />
      </div>
      {chosen ? (
        <Badge variant={chosen.status === 'tested' ? 'success' : 'outline'} className="mb-1.5">
          {chosen.status}
        </Badge>
      ) : null}
    </div>
  )
}
