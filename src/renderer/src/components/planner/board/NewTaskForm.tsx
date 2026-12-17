import { useId, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import type { Plan } from '../../../../../shared/planner/planner-types'
import { OptionSelect } from '../agents/OptionSelect'
import { run, toCliError } from '../lib/planner-client'
import { toastOk } from '../lib/toasts'
import { ParamFields } from './ParamFields'
import { useWorkflowCatalog } from './use-workflow-catalog'

const ID_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/

export function NewTaskForm({
  open,
  taken,
  onOpenChange,
  onCreated
}: {
  open: boolean
  taken: readonly string[]
  onOpenChange: (open: boolean) => void
  onCreated: (created: { planId: string; taskId: string }) => void
}): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <NewTaskBody taken={taken} onClose={() => onOpenChange(false)} onCreated={onCreated} />
      ) : null}
    </Dialog>
  )
}

function NewTaskBody({
  taken,
  onClose,
  onCreated
}: {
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
  const [hitl, setHitl] = useState(true)
  const [params, setParams] = useState<Record<string, string>>({})
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const { list, entry, chosen, versionLoading } = useWorkflowCatalog({ workflowId, version })
  const workflows = list.data?.workflows ?? []

  const idProblem = !ID_PATTERN.test(id)
    ? t('planner.new.idInvalid', 'Use lowercase letters, digits, dots, dashes and underscores.')
    : taken.includes(id)
      ? t('planner.new.idTaken', 'A task with this ID already exists.')
      : null
  const requestProblem =
    request.trim() === '' ? t('planner.new.requestRequired', 'Describe the request.') : null
  const showProblems = touched

  const submit = async (): Promise<void> => {
    setTouched(true)
    if (!chosen || idProblem || requestProblem) {
      return
    }
    const args = [
      'plan',
      'create',
      id,
      '@file:request.md',
      '--workflow',
      `${chosen.id}@${chosen.version}`,
      hitl ? '--hitl' : '--no-hitl'
    ]
    for (const [k, v] of Object.entries(params)) {
      if (v !== '') {
        args.push('--param', `${k}=${v}`)
      }
    }
    setBusy(true)
    setFailure(null)
    try {
      const created = await run<Pick<Plan, 'order'>>([...args, '--yes'], {
        files: { 'request.md': request }
      })
      toastOk(t('planner.new.created', 'Created task {{value0}}', { value0: id }))
      onCreated({ planId: id, taskId: created.order[0] ?? id })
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
          <DialogTitle>{t('planner.new.title', 'New task')}</DialogTitle>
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
          <Textarea
            id={`${ids}-request`}
            rows={4}
            value={request}
            required
            aria-invalid={showProblems && requestProblem !== null ? true : undefined}
            aria-describedby={showProblems && requestProblem ? `${ids}-request-error` : undefined}
            onBlur={() => setTouched(true)}
            onChange={(e) => setRequest(e.target.value)}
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
              choices={workflows.map((w) => ({ value: w.workflow.id, label: w.workflow.id }))}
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
        {list.error ? <DialogError>{list.error.message}</DialogError> : null}
        <div aria-busy={versionLoading}>
          <ParamFields params={chosen?.params ?? {}} values={params} onChange={setParams} />
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id={`${ids}-hitl`}
            checked={hitl}
            onCheckedChange={(v) => setHitl(v === true)}
          />
          <Label htmlFor={`${ids}-hitl`} variant="control">
            {t('planner.new.hitl', 'Human in the loop')}
          </Label>
        </div>
        {failure ? <DialogError>{failure}</DialogError> : null}
        <DialogFooter>
          <DialogCancel />
          <Button type="submit" size="sm" disabled={busy || !chosen}>
            {t('planner.new.create', 'Create task')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
