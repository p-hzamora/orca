import { Code2, FileText, PencilLine, Save } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTranslate } from '@/i18n/use-translate'
import type { OrcaModels } from '../../../../../shared/planner/planner-channels'
import type { StepEntry } from '../../../../../shared/planner/planner-types'
import { plannerClient, toCliError } from '../lib'
import { listOrcaModels } from '../lib/orca'
import { toastError, toastOk } from '../lib/toasts'
import { useCatalog } from '../mentions'
import { KindIcon } from '../domain/StepBits'
import {
  catalogueNames,
  emptyStep,
  fromStep,
  stepProblems,
  toStepYaml,
  type StepDraft
} from '../domain/step-model'
import { problemText } from './problem-text'
import type { Scope } from '../domain/scope'
import { StepBriefTab } from './StepBriefTab'
import { StepForm } from './StepForm'
import { useShownRef } from '../domain/step-ref'
import { useUnsavedPlannerChanges } from '../lib/unsaved-changes'

type StepEditorProps = {
  entry: StepEntry | null
  creating: boolean
  scope: Scope
  onSaved: (id: string) => void
  onCancel: () => void
}

type SavedStep = StepEntry & { outcome?: string }

const FORM_ID = 'planner-step-form'

export function StepEditor({
  entry,
  creating,
  scope,
  onSaved,
  onCancel
}: StepEditorProps): React.JSX.Element {
  const t = useTranslate()
  const shownRef = useShownRef()
  const { catalog, status } = useCatalog()
  const [models, setModels] = useState<OrcaModels | undefined>()
  const [draft, setDraft] = useState<StepDraft>(() => (entry ? fromStep(entry.step) : emptyStep()))
  const [initial] = useState(draft)
  const [layer, setLayer] = useState<'project' | 'user'>(scope === 'user' ? 'user' : 'project')
  const [saving, setSaving] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const [serverProblems, setServerProblems] = useState<string[]>([])

  useEffect(() => {
    let live = true
    listOrcaModels().then(
      (list) => live && setModels(list),
      () => live && setModels({ agents: [] })
    )
    return () => {
      live = false
    }
  }, [])

  const names = status === 'ready' ? catalogueNames(catalog) : null
  const yaml = useMemo(() => toStepYaml(draft, names), [draft, names])
  const problems = useMemo(() => stepProblems(draft), [draft])
  const store = entry ? (entry.layer === 'user' ? 'user' : 'project') : layer
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(initial), [draft, initial])
  useUnsavedPlannerChanges(dirty)

  const save = async (): Promise<void> => {
    setAttempted(true)
    if (problems.length > 0) {
      return
    }
    setSaving(true)
    setServerProblems([])
    const files = { 'step.yaml': yaml }
    try {
      await plannerClient(['step', 'validate', '@file:step.yaml'], { files })
      const saved = await plannerClient<SavedStep>(
        [
          'step',
          creating ? 'create' : 'edit',
          draft.id,
          '--from',
          '@file:step.yaml',
          ...(store === 'user' ? ['--user'] : []),
          '--yes'
        ],
        { files }
      )
      const ref = `${saved.step.id}@${saved.step.version}`
      toastOk(
        saved.outcome === 'versioned'
          ? t(
              'planner.steps.savedVersioned',
              'Saved {{value0}}: the earlier version is pinned, so this is a new one',
              { value0: ref }
            )
          : saved.outcome === 'unchanged'
            ? t('planner.steps.unchanged', '{{value0}} is unchanged', { value0: ref })
            : t('planner.steps.saved', 'Saved {{value0}}', { value0: ref })
      )
      setSaving(false)
      onSaved(saved.step.id)
    } catch (error) {
      setSaving(false)
      const cli = toCliError(error)
      const found = cli.metadata?.problems
      setServerProblems(Array.isArray(found) ? found.map(String) : [])
      toastError(cli)
    }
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
        {dirty ? <Badge variant="warning">{t('planner.steps.unsaved', 'unsaved')}</Badge> : null}
        <div className="flex-1" />
        <TabsList size="segmented" aria-label={t('planner.steps.editorTabs', 'Step views')}>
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
            models={models}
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
          <Button
            type="submit"
            form={FORM_ID}
            size="toolbar"
            disabled={saving}
            aria-busy={saving}
            onClick={() => void save()}
          >
            <Save aria-hidden />
            {creating ? t('planner.steps.create', 'Create') : t('planner.steps.save', 'Save')}
          </Button>
        </div>
      </footer>
    </Tabs>
  )
}
