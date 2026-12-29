import {
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Code2,
  Network,
  Redo2,
  Save,
  Trash2,
  Type,
  Undo2
} from 'lucide-react'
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
import { cn } from '@/lib/class-names'
import type { Workflow, WorkflowShow } from '#shared/planner/planner-types'
import { OptionSelect } from '../../agents/OptionSelect'
import type { TerminalText } from '../model/layout'
import type { Direction } from '../model/model'
import { NewWorkflow } from './NewWorkflow'
import { PageControl } from '../page/PageControl'
import type { Target } from '../page/settings'
import type { Issue, Scope } from '../model/workflow-actions'

function ToggleButton({
  label,
  pressed,
  onClick,
  disabled,
  children
}: {
  label: string
  pressed: boolean
  onClick: () => void
  disabled?: boolean
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex h-6 items-center gap-1.5 rounded-sm px-2 text-xs disabled:opacity-50 [&>svg]:size-3.5',
        pressed ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground'
      )}
    >
      {children}
    </button>
  )
}

type ToolbarProps = {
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
  hasDraft: boolean
  yaml: boolean
  direction: Direction
  terminalText: TerminalText
  target: Target
  fit: number | null
  canUndo: boolean
  canRedo: boolean
  onCancelNaming: () => void
  onCreate: (id: string, scope: Scope) => void
  onSwitch: (id: string) => void
  onPickVersion: (v: number) => void
  onToggleProblems: () => void
  onDelete: () => void
  onUndo: () => void
  onRedo: () => void
  onTurn: (d: Direction) => void
  onText: (t: TerminalText) => void
  onTarget: (t: Target) => void
  pageOpen: boolean
  onPageOpen: (open: boolean) => void
  onYaml: () => void
  onValidate: () => void
  onSave: () => void
  onSaveVersion: () => void
  /** Import, Group and Share, placed before the YAML switch. */
  extras?: React.ReactNode
}

/** The band over the editor: which workflow, its versions and state, history, layout, page, validate and save. */
export function WorkflowsToolbar(p: ToolbarProps): React.JSX.Element {
  const t = useTranslate()
  const { naming, ids, allWorkflows, fresh, current, loaded, versions, shownVersion, dirty } = p
  const { issues, checking, problemsHidden, hasDraft, yaml, direction, terminalText } = p
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-(--rail-page-gutter) py-1.5">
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
        <div
          role="group"
          aria-label={t('planner.workflows.history', 'History')}
          className="flex rounded-md border border-input p-0.5"
        >
          <button
            type="button"
            aria-label={t('planner.workflows.undo', 'Undo')}
            title={t('planner.workflows.undoTitle', 'Undo (Ctrl+Z)')}
            disabled={!p.canUndo}
            onClick={p.onUndo}
            className="grid h-6 w-7 place-items-center rounded-sm text-muted-foreground hover:text-foreground disabled:opacity-40 [&>svg]:size-3.5"
          >
            <Undo2 />
          </button>
          <button
            type="button"
            aria-label={t('planner.workflows.redo', 'Redo')}
            title={t('planner.workflows.redoTitle', 'Redo (Ctrl+Y or Ctrl+Shift+Z)')}
            disabled={!p.canRedo}
            onClick={p.onRedo}
            className="grid h-6 w-7 place-items-center rounded-sm text-muted-foreground hover:text-foreground disabled:opacity-40 [&>svg]:size-3.5"
          >
            <Redo2 />
          </button>
        </div>
      ) : null}
      {!yaml ? (
        <div
          role="group"
          aria-label={t('planner.workflows.layout', 'Layout')}
          className="flex rounded-md border border-input p-0.5"
        >
          <ToggleButton
            label={t('planner.workflows.vertical', 'Vertical layout')}
            pressed={direction === 'TB'}
            disabled={!hasDraft}
            onClick={() => p.onTurn('TB')}
          >
            <ArrowDown />
          </ToggleButton>
          <ToggleButton
            label={t('planner.workflows.horizontal', 'Horizontal layout')}
            pressed={direction === 'LR'}
            disabled={!hasDraft}
            onClick={() => p.onTurn('LR')}
          >
            <ArrowRight />
          </ToggleButton>
        </div>
      ) : null}
      {!yaml ? (
        <div
          role="group"
          aria-label={t('planner.workflows.endText', 'Start/End text')}
          className="flex rounded-md border border-input p-0.5"
        >
          <ToggleButton
            label={t('planner.workflows.textAcross', 'Horizontal text')}
            pressed={terminalText === 'horizontal'}
            disabled={!hasDraft}
            onClick={() => p.onText('horizontal')}
          >
            <Type />
          </ToggleButton>
          <ToggleButton
            label={t('planner.workflows.textUp', 'Vertical text')}
            pressed={terminalText === 'vertical'}
            disabled={!hasDraft}
            onClick={() => p.onText('vertical')}
          >
            <Type className="-rotate-90" />
          </ToggleButton>
        </div>
      ) : null}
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
