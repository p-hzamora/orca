import { ArrowLeft, CheckCircle2, ChevronDown, Code2, Network, Save, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { Workflow, WorkflowShow } from '#shared/planner/planner-types'
import { OptionSelect } from '../../agents/OptionSelect'
import { PageControl } from '../page/PageControl'
import type { Target } from '../page/settings'
import { NewWorkflow } from './NewWorkflow'
import type { Issue, Scope } from '../model/workflow-actions'

type ToolbarProps = {
  hasDraft: boolean
  target: Target
  fit: number | null
  onTarget: (t: Target) => void
  pageOpen: boolean
  onPageOpen: (open: boolean) => void
  naming: boolean
  ids: string[]
  allWorkflows: WorkflowShow[]
  fresh: { id: string; scope: Scope } | null
  current: string | null
  loaded: Workflow | undefined
  versions: number[]
  shownVersion: number | undefined
  dirty: boolean
  issues: Issue[] | null
  checking: boolean
  problemsHidden: boolean
  yaml: boolean
  onCancelNaming: () => void
  onCreate: (id: string, scope: Scope) => void
  onBack: () => void
  onSwitch: (id: string) => void
  onPickVersion: (v: number) => void
  onToggleProblems: () => void
  onDelete: () => void
  onYaml: () => void
  onValidate: () => void
  onSave: () => void
  onSaveVersion: () => void
  /** Import and Share, placed before the YAML switch. */
  extras?: React.ReactNode
}

/** The band over the editor: which workflow, its versions and state, page, validate and save. */
export function WorkflowsToolbar(p: ToolbarProps): React.JSX.Element {
  const t = useTranslate()
  const { naming, ids, allWorkflows, fresh, current, loaded, versions, shownVersion, dirty } = p
  const { issues, checking, problemsHidden, hasDraft, yaml } = p
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-(--rail-page-gutter) py-1.5">
      <Button
        type="button"
        variant="ghost-muted"
        size="icon-toolbar"
        aria-label={t('planner.workflows.back', 'All workflows')}
        title={t('planner.workflows.back', 'All workflows')}
        onClick={p.onBack}
      >
        <ArrowLeft />
      </Button>
      {naming ? (
        <NewWorkflow taken={ids} onCancel={p.onCancelNaming} onCreate={p.onCreate} />
      ) : (
        <div className="w-52 min-w-0">
          <OptionSelect
            aria-label={t('planner.workflows.pick', 'Workflow')}
            value={current}
            onChange={(v) => v && p.onSwitch(v)}
            choices={[
              ...(fresh
                ? [
                    {
                      value: fresh.id,
                      label: t('planner.workflows.freshName', '{{value0}} (new)', {
                        value0: fresh.id
                      })
                    }
                  ]
                : []),
              ...allWorkflows.map((w) => ({
                value: w.workflow.id,
                label: `${w.workflow.id} (${w.layer})`
              })),
              { value: '+new', label: t('planner.workflows.newWorkflow', '+ New workflow…') }
            ]}
            emptyLabel={t('planner.workflows.pickEmpty', 'Pick a workflow')}
          />
        </div>
      )}
      {loaded && !fresh ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="toolbar"
              aria-label={t('planner.workflows.versions', 'Versions')}
            >
              v{loaded.version} {loaded.status}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {versions.map((v) => (
              <DropdownMenuItem key={v} onSelect={() => p.onPickVersion(v)}>
                {t('planner.workflows.versionItem', 'Version {{value0}}', { value0: v })}
                {v === shownVersion ? ' ✓' : ''}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      {dirty ? <Badge variant="warning">{t('planner.workflows.unsaved', 'unsaved')}</Badge> : null}
      {dirty ? (
        issues?.length && !checking ? (
          <button
            type="button"
            onClick={p.onToggleProblems}
            aria-pressed={!problemsHidden}
            title={t('planner.workflows.toggleProblems', 'Show or hide the problems')}
          >
            <Badge variant="destructive">
              {t('planner.workflows.problemCount', '{{value0}} problem(s)', {
                value0: issues.length
              })}
            </Badge>
          </button>
        ) : (
          <Badge variant={checking || !issues ? 'outline' : 'success'}>
            {checking
              ? t('planner.workflows.checking', 'checking…')
              : issues
                ? t('planner.workflows.validBadge', 'valid')
                : t('planner.workflows.notChecked', 'not checked')}
          </Badge>
        )
      ) : null}
      {current && !fresh && !naming ? (
        <Button variant="ghost-muted-destructive" size="toolbar" onClick={p.onDelete}>
          <Trash2 /> {t('planner.workflows.delete.button', 'Delete workflow')}
        </Button>
      ) : null}
      <div className="flex-1" />
      {!yaml ? (
        <PageControl
          page={p.target}
          fit={p.fit}
          disabled={!hasDraft}
          open={p.pageOpen}
          onOpenChange={p.onPageOpen}
          onChange={p.onTarget}
        />
      ) : null}
      {p.extras}
      <Button variant="outline" size="toolbar" onClick={p.onYaml} aria-pressed={yaml}>
        {yaml ? <Network /> : <Code2 />}
        {yaml ? t('planner.workflows.diagram', 'Diagram') : t('planner.workflows.yaml', 'YAML')}
      </Button>
      <Button
        variant="outline"
        size="toolbar"
        disabled={!hasDraft || checking}
        aria-busy={checking}
        onClick={p.onValidate}
      >
        <CheckCircle2 /> {t('planner.workflows.validate', 'Validate')}
      </Button>
      <ButtonGroup>
        <Button size="toolbar" onClick={p.onSave} disabled={!hasDraft || !dirty}>
          <Save /> {t('planner.workflows.save', 'Save')}
        </Button>
        {loaded && !fresh ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon-toolbar"
                disabled={!hasDraft}
                aria-label={t('planner.workflows.saveMore', 'More ways to save')}
              >
                <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={p.onSaveVersion}>
                {t('planner.workflows.saveVersion', 'Save as new version')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </ButtonGroup>
    </div>
  )
}
