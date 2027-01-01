import { ChevronDown, Code2, FileText, PencilLine, Save } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTranslate } from '@/i18n/use-translate'
import type { StepDefinitionEntry } from '#shared/planner/planner-types'
import { useCatalog } from '../mentions'
import { KindIcon } from '../domain/StepBits'
import { catalogueNames, stepProblems, toStepYaml } from '../domain/step-model'
import { problemText } from './problem-text'
import type { Scope } from '../domain/scope'
import { StepBriefTab } from './StepBriefTab'
import { StepForm } from './StepForm'
import { useShownRef } from '../domain/step-ref'
import { privateCopyId, workflowsUsing } from '../domain/step-users'
import { SharedStepDialog } from './SharedStepDialog'
import { StepOwnerControl } from './StepOwnerControl'
import { useSaveStep } from './use-save-step'
import type { StepDraftState } from './use-step-draft'

type StepEditorProps = {
  entry: StepDefinitionEntry | null
  state: StepDraftState
  creating: boolean
  scope: Scope
  /** The workflow the step was opened from; a private copy is made for it. */
  within?: string
  takenIds: ReadonlySet<string>
  onSaved: (saved: StepDefinitionEntry) => void
  onShared: () => void
  onCancel: () => void
}

const FORM_ID = 'planner-step-form'

export function StepEditor({
  entry,
  state,
  creating,
  scope,
  within,
  takenIds,
  onSaved,
  onShared,
  onCancel
}: StepEditorProps): React.JSX.Element {
  const t = useTranslate()
  const shownRef = useShownRef()
  const { catalog, status } = useCatalog()
  const { draft, setDraft, dirty } = state
  const [attempted, setAttempted] = useState(false)
  const [asking, setAsking] = useState(false)
  const [layer, setLayer] = useState<'project' | 'user'>(scope === 'user' ? 'user' : 'project')

  const names = status === 'ready' ? catalogueNames(catalog) : null
  const yaml = useMemo(() => toStepYaml(draft, names), [draft, names])
  const problems = useMemo(() => stepProblems(draft), [draft])
  const store = entry ? (entry.layer === 'user' ? 'user' : 'project') : layer
  const { save, saving, serverProblems } = useSaveStep({ store, onSaved })
  const users = entry ? workflowsUsing(entry) : []
  const others = users.filter((name) => name !== within)

  const submit = (how: 'replace' | 'version', askFirst: boolean): void => {
    setAttempted(true)
    setAsking(false)
    if (problems.length > 0) {
      return
    }
    if (!entry) {
      void save({ how: 'create', id: draft.id, yaml })
    } else if (askFirst && dirty && (within ? others.length > 0 : users.length > 1)) {
      setAsking(true)
    } else {
      void save({ how, id: draft.id, version: entry.step.version, yaml })
    }
  }
  const saveCopy = (workflow: string): void => {
    setAsking(false)
    const id = privateCopyId(draft.id, workflow, takenIds)
    // A role's variant belongs to one step, so the copy does not take it.
    const copy = toStepYaml({ ...draft, id, implements: '', variant: '' }, names)
    void save({ how: 'copy', id, yaml: copy })
  }

  const shown = attempted ? problems : []
  return (
    <Tabs defaultValue="edit" className="min-h-0 min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-(--rail-page-gutter) py-2">
        <KindIcon kind={draft.kind} />
        <span className="font-mono text-sm font-semibold">
          {draft.id || t('planner.steps.newStep', 'New step')}
        </span>
        {entry ? (
          <Badge variant="outline">
            {shownRef(`${entry.step.id}@${entry.step.version}`)} · {entry.layer}
          </Badge>
        ) : (
          <Badge variant="secondary">{t('planner.steps.badgeNew', 'new')}</Badge>
        )}
        {entry ? <StepOwnerControl entry={entry} onChanged={onShared} /> : null}
        {dirty ? <Badge variant="warning">{t('planner.steps.unsaved', 'unsaved')}</Badge> : null}
        <div className="flex-1" />
        <TabsList
          size="segmented"
          aria-label={t('planner.steps.editorTabs', 'Step definition views')}
        >
          <TabsTrigger value="edit">
            <PencilLine aria-hidden />
            {t('planner.steps.tabEdit', 'Edit')}
          </TabsTrigger>
          <TabsTrigger value="yaml">
            <Code2 aria-hidden />
            {t('planner.steps.tabYaml', 'YAML')}
          </TabsTrigger>
          <TabsTrigger value="brief" disabled={creating}>
            <FileText aria-hidden />
            {t('planner.steps.tabBrief', 'Brief')}
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="edit" className="flex min-h-0 flex-col">
        <ScrollArea className="min-h-0 flex-1">
          <StepForm
            draft={draft}
            onChange={setDraft}
            showProblems={attempted}
            problems={problems}
            locked={!creating}
            catalog={catalog}
            catalogStatus={status}
            layer={creating ? layer : undefined}
            onLayerChange={creating ? setLayer : undefined}
          />
        </ScrollArea>
      </TabsContent>
      <TabsContent value="yaml" className="flex min-h-0 flex-col">
        <ScrollArea className="min-h-0 flex-1">
          <pre className="px-(--rail-page-gutter) py-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
            {yaml}
          </pre>
        </ScrollArea>
      </TabsContent>
      <TabsContent value="brief" className="flex min-h-0 flex-col">
        {entry ? <StepBriefTab id={entry.step.id} version={entry.step.version} /> : null}
      </TabsContent>
      <footer className="flex flex-col gap-2 border-t border-border px-(--rail-page-gutter) py-2">
        {shown.length > 0 || serverProblems.length > 0 ? (
          <ul
            role="alert"
            className="scrollbar-sleek flex max-h-24 flex-col gap-0.5 overflow-y-auto text-xs text-destructive"
          >
            {shown.map((p) => (
              <li key={p}>{problemText(p, t)}</li>
            ))}
            {serverProblems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        ) : null}
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="toolbar"
            disabled={saving}
            onClick={onCancel}
          >
            {t('planner.steps.cancel', 'Cancel')}
          </Button>
          <ButtonGroup>
            <Button
              type="submit"
              form={FORM_ID}
              size="toolbar"
              disabled={saving}
              aria-busy={saving}
              onClick={() => submit('replace', true)}
            >
              <Save aria-hidden />
              {creating ? t('planner.steps.create', 'Create') : t('planner.steps.save', 'Save')}
            </Button>
            {entry ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    size="icon-toolbar"
                    disabled={saving}
                    aria-label={t('planner.steps.saveMore', 'More ways to save')}
                  >
                    <ChevronDown aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => submit('version', false)}>
                    {t('planner.steps.saveVersion', 'Save as new version')}
                  </DropdownMenuItem>
                  {within ? (
                    <DropdownMenuItem
                      disabled={problems.length > 0}
                      onSelect={() => saveCopy(within)}
                    >
                      {t('planner.steps.saveCopy', 'Make a private copy for {{value0}}', {
                        value0: within
                      })}
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </ButtonGroup>
        </div>
      </footer>
      <SharedStepDialog
        open={asking}
        stepId={draft.id}
        workflows={users}
        within={within}
        onOpenChange={setAsking}
        onAll={() => submit('replace', false)}
        onVersion={() => submit('version', false)}
        onOnlyThis={() => within && saveCopy(within)}
      />
    </Tabs>
  )
}
