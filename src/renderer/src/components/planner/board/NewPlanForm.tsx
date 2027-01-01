import { useId, useState } from 'react'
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
import { PLANNER_ID_PATTERN } from '@/lib/planner/plan-id'
import { DefaultAgentFields } from '../agents'
import { OptionSelect } from '../agents/OptionSelect'
import { SubmitButton } from '../ui/SubmitButton'
import { run, toCliError } from '../lib/planner-client'
import { attachPlan } from '../lib/plan-attach'
import { findWorkspace } from '../lib/use-local-workspaces'
import { toastOk } from '../lib/toasts'
import { planAgentFlags, type PlanAgents } from './plan-agents'
import { useWorkspaceOptions } from './use-workspace-options'

const NO_AGENTS: PlanAgents = { coordinator: null, worker: null }

/** Creates an empty open plan; its tasks are added afterwards. */
export function NewPlanForm({
  open,
  taken,
  onOpenChange,
  onCreated
}: {
  open: boolean
  taken: readonly string[]
  onOpenChange: (open: boolean) => void
  onCreated: (planId: string) => void
}): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <NewPlanBody taken={taken} onClose={() => onOpenChange(false)} onCreated={onCreated} />
      ) : null}
    </Dialog>
  )
}

function NewPlanBody({
  taken,
  onClose,
  onCreated
}: {
  taken: readonly string[]
  onClose: () => void
  onCreated: (planId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const [id, setId] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [hitl, setHitl] = useState(true)
  const [agents, setAgents] = useState(NO_AGENTS)
  const [touched, setTouched] = useState(false)
  const { workspaces, options } = useWorkspaceOptions(null)
  const [workspaceId, setWorkspaceId] = useState<string | null>(null)
  const workspace = workspaceId === null ? undefined : findWorkspace(workspaces, workspaceId)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const problem = !PLANNER_ID_PATTERN.test(id)
    ? t('planner.new.idInvalid', 'Use lowercase letters, digits, dots, dashes and underscores.')
    : taken.includes(id)
      ? t('planner.newPlan.idTaken', 'A plan with this ID already exists.')
      : null
  const shown = touched ? problem : null

  const submit = async (): Promise<void> => {
    setTouched(true)
    if (problem) {
      return
    }
    setBusy(true)
    setFailure(null)
    try {
      await run([
        'plan',
        'create',
        id,
        hitl ? '--hitl' : '--no-hitl',
        ...(name !== '' ? ['--name', name] : []),
        ...(description !== '' ? ['--description', description] : []),
        ...planAgentFlags(NO_AGENTS, agents),
        '--yes'
      ])
      toastOk(t('planner.newPlan.created', 'Created plan {{value0}}', { value0: id }))
      if (workspace) {
        await attachPlan(id, workspace)
      }
      onCreated(id)
      onClose()
    } catch (error) {
      setFailure(toCliError(error).message)
      setBusy(false)
    }
  }

  return (
    <DialogContent className="sm:max-w-md">
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('planner.newPlan.title', 'New plan')}</DialogTitle>
          <DialogDescription>
            {t('planner.newPlan.description', 'Give the plan an ID, then add its tasks.')}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${ids}-id`}>{t('planner.newPlan.name', 'Plan ID')}</Label>
          <Input
            id={`${ids}-id`}
            autoComplete="off"
            spellCheck={false}
            required
            value={id}
            aria-invalid={shown ? true : undefined}
            aria-describedby={shown ? `${ids}-error` : undefined}
            onChange={(event) => setId(event.target.value.toLowerCase())}
          />
          {shown ? (
            <p id={`${ids}-error`} className="text-xs text-destructive">
              {shown}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${ids}-name`}>
            {t('planner.newPlan.optionalName', 'Name (optional)')}
          </Label>
          <Input
            id={`${ids}-name`}
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${ids}-description`}>
            {t('planner.newPlan.optionalDescription', 'Description (optional)')}
          </Label>
          <Textarea
            id={`${ids}-description`}
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${ids}-workspace`}>
            {t('planner.newPlan.workspace', 'Workspace (optional)')}
          </Label>
          <OptionSelect
            id={`${ids}-workspace`}
            value={workspaceId}
            emptyLabel={t('planner.workspace.none', 'None')}
            choices={options}
            disabled={busy}
            onChange={setWorkspaceId}
          />
          <p className="text-xs text-muted-foreground">
            {t(
              'planner.newPlan.workspaceNote',
              "Every task runs in the workspace's project. You can choose it later."
            )}
          </p>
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
        <DefaultAgentFields
          {...agents}
          disabled={busy}
          project={workspace?.projectPaths[0]}
          onChange={setAgents}
        />
        {failure ? <DialogError>{failure}</DialogError> : null}
        <DialogFooter>
          <DialogCancel />
          <SubmitButton type="submit" size="sm" disabled={busy}>
            {t('planner.newPlan.submit', 'Create')}
          </SubmitButton>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
