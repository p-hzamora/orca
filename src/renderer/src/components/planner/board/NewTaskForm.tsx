import { useId, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel, DialogError } from '@/components/ui/dialog-parts'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import { SubmitButton } from '../ui/SubmitButton'
import { RequestEditor } from '../ui/RequestEditor'
import { OptionSelect } from '../agents/OptionSelect'
import { run, toCliError } from '../lib/planner-client'
import { usePlanProject } from '../lib/use-plan-project'
import { neededInputs, startsAlone } from '../domain/startable'
import { toastOk } from '../lib/toasts'
import { ParamFields } from './ParamFields'
import { PLANNER_ID_PATTERN } from './plan-id'
import { PlanProjectNote } from './PlanProjectNote'
import { useWorkflowCatalog } from './use-workflow-catalog'
import { useWorkflowChoices } from './use-workflow-choices'

export function NewTaskForm({
  open,
  planId,
  taken,
  onOpenChange,
  onCreated
}: {
  open: boolean
  /** The open plan the task is added to; it also sets whether a person is in the loop. */
  planId: string
  taken: readonly string[]
  onOpenChange: (open: boolean) => void
  onCreated: (created: { planId: string; taskId: string }) => void
}): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <NewTaskBody
          planId={planId}
          taken={taken}
          onClose={() => onOpenChange(false)}
          onCreated={onCreated}
        />
      ) : null}
    </Dialog>
  )
}

function NewTaskBody({
  planId,
  taken,
  onClose,
  onCreated
}: {
  planId: string
  taken: readonly string[]
  onClose: () => void
  onCreated: (created: { planId: string; taskId: string }) => void
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const [id, setId] = useState('')
  const [request, setRequest] = useState('')
  const [workflowId, setWorkflowId] = useState<string | null>(null)
  const [version, setVersion] = useState<number | null>(null)
  const [params, setParams] = useState<Record<string, string>>({})
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const project = usePlanProject(planId)
  const { list, entry, chosen, versionLoading } = useWorkflowCatalog({ workflowId, version })
  const workflows = list.data?.workflows ?? []
  const startable = chosen !== undefined && startsAlone(chosen)
  const choices = useWorkflowChoices(workflows)

  const idProblem = !PLANNER_ID_PATTERN.test(id)
    ? t('planner.new.idInvalid', 'Use lowercase letters, digits, dots, dashes and underscores.')
    : taken.includes(id)
      ? t('planner.new.idTaken', 'A task with this ID already exists.')
      : null
  const requestProblem =
    request.trim() === '' ? t('planner.new.requestRequired', 'Describe the request.') : null
  const showProblems = touched

  const submit = async (): Promise<void> => {
    setTouched(true)
    if (!chosen || !startable || idProblem || requestProblem) {
      return
    }
    const args = [
      'task',
      'create',
      id,
      '@file:request.md',
      '--plan',
      planId,
      '--workflow',
      `${chosen.id}@${chosen.version}`,
      ...(project === null ? ['--no-project'] : [])
    ]
    for (const [k, v] of Object.entries(params)) {
      if (v !== '') {
        args.push('--param', `${k}=${v}`)
      }
    }
    setBusy(true)
    setFailure(null)
    try {
      await run([...args, '--yes'], {
        files: { 'request.md': request },
        project: project ?? undefined
      })
      toastOk(t('planner.new.created', 'Created task {{value0}}', { value0: id }))
      onCreated({ planId, taskId: id })
      onClose()
    } catch (error) {
      setFailure(toCliError(error).message)
      setBusy(false)
    }
  }

  return (
    <DialogContent className="sm:max-w-2xl">
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {t('planner.new.titleInPlan', 'New task in {{value0}}', { value0: planId })}
          </DialogTitle>
          <DialogDescription>
            {t(
              'planner.new.description',
              'Pick a workflow and describe what the task should deliver.'
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${ids}-id`}>{t('planner.new.id', 'Task ID')}</Label>
          <Input
            id={`${ids}-id`}
            autoComplete="off"
            spellCheck={false}
            value={id}
            required
            aria-invalid={showProblems && idProblem !== null ? true : undefined}
            aria-describedby={showProblems && idProblem ? `${ids}-id-error` : undefined}
            onBlur={() => setTouched(true)}
            onChange={(e) => setId(e.target.value.toLowerCase())}
          />
          {showProblems && idProblem ? (
            <p id={`${ids}-id-error`} className="text-xs text-destructive">
              {idProblem}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${ids}-request`}>
            {t('planner.new.request', 'Request, with acceptance criteria and paths')}
          </Label>
          <RequestEditor
            id={`${ids}-request`}
            rows={4}
            value={request}
            required
            aria-invalid={showProblems && requestProblem !== null ? true : undefined}
            aria-describedby={showProblems && requestProblem ? `${ids}-request-error` : undefined}
            onBlur={() => setTouched(true)}
            onChange={setRequest}
          />
          {showProblems && requestProblem ? (
            <p id={`${ids}-request-error`} className="text-xs text-destructive">
              {requestProblem}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-40 flex-col gap-1.5">
            <Label htmlFor={`${ids}-workflow`}>{t('planner.new.workflow', 'Workflow')}</Label>
            <OptionSelect
              id={`${ids}-workflow`}
              value={entry?.workflow.id ?? null}
              loading={list.data === undefined && list.error === undefined}
              emptyLabel={t('planner.new.noWorkflow', 'No workflow')}
              choices={choices}
              onChange={(next) => {
                setWorkflowId(next)
                setVersion(null)
                setParams({})
              }}
            />
          </div>
          <div className="flex min-w-32 flex-col gap-1.5">
            <Label htmlFor={`${ids}-version`}>{t('planner.new.version', 'Version')}</Label>
            <OptionSelect
              id={`${ids}-version`}
              value={String(version ?? entry?.workflow.version ?? '') || null}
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
                setVersion(next === null ? null : Number(next))
                setParams({})
              }}
            />
          </div>
          {chosen ? (
            <Badge variant={chosen.status === 'tested' ? 'success' : 'outline'} className="mb-1.5">
              {chosen.status}
            </Badge>
          ) : null}
        </div>
        {chosen && !startable ? (
          <DialogError>
            {t(
              'planner.new.versionNeedsInputs',
              'This version runs only inside another workflow, which gives it {{value0}}.',
              { value0: neededInputs(chosen).join(', ') }
            )}
          </DialogError>
        ) : null}
        <PlanProjectNote project={project} />
        {list.error ? <DialogError>{list.error.message}</DialogError> : null}
        <div aria-busy={versionLoading}>
          <ParamFields params={chosen?.params ?? {}} values={params} onChange={setParams} />
        </div>
        {failure ? <DialogError>{failure}</DialogError> : null}
        <DialogFooter>
          <DialogCancel />
          <SubmitButton type="submit" size="sm" disabled={busy || !startable}>
            {t('planner.new.submit', 'Create')}
          </SubmitButton>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
