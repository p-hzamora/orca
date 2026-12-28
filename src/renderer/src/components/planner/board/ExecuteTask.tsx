import { errorMessage } from '#shared/errors/error-message'
import { useEffect, useId, useState } from 'react'
import { Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel, DialogError } from '@/components/ui/dialog-parts'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { OrcaModels } from '#shared/planner/planner-channels'
import type { ExecuteModels, TargetKey, TargetPrompterPort } from '#shared/planner/planner-ports'
import type { Task } from '#shared/planner/planner-types'
import { EffortSelect } from '../agents/selects'
import { loadModels, saveModels } from '../lib/execute-models'
import { toastOk } from '../lib/toasts'
import { agentOfModel, withCatalogModels } from '../agents/agent-models'
import {
  buildCoordinatorPrompt,
  dispatchSteps,
  executeBlockReason,
  validTargetValue,
  type Instructions
} from './execute'
import type { ExecuteResult } from './execute-flow'
import type { PlannerFlows } from './flows'

type Answer = Awaited<ReturnType<TargetPrompterPort['askTargets']>>
type Asking = { missing: TargetKey[]; resolve: (answer: Answer) => void }

/** Every model Orca lists, grouped by the agent that runs it. */
function ModelMenu({
  id,
  value,
  models,
  disabled,
  onChange
}: {
  id: string
  value: string
  models: OrcaModels | undefined
  disabled: boolean
  onChange: (model: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const known = models?.agents.some((a) => a.models.some((m) => m.id === value)) ?? false
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled || models === undefined}>
      <SelectTrigger id={id} size="xs" className="w-full">
        <SelectValue placeholder={t('planner.agents.loading', 'Loading models…')} />
      </SelectTrigger>
      <SelectContent>
        {known || models !== undefined ? null : <SelectItem value={value}>{value}</SelectItem>}
        {(models?.agents ?? []).map((agent) => (
          <SelectGroup key={agent.id}>
            <SelectLabel>{agent.id}</SelectLabel>
            {agent.models.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.label} ({m.id})
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  )
}

/** The coordinator and worker models a run uses, and the worker's effort. */
function ExecuteModelFields({
  models,
  orcaModels,
  running,
  choose,
  setModels
}: {
  models: ExecuteModels
  orcaModels: OrcaModels | undefined
  running: boolean
  choose: (next: ExecuteModels) => void
  setModels: (next: ExecuteModels) => void
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const workerAgent = agentOfModel(orcaModels, models.worker)
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={`${ids}-coordinator`}>
          {t('planner.execute.coordinatorModel', 'Coordinator model')}
        </Label>
        <ModelMenu
          id={`${ids}-coordinator`}
          value={models.coordinator}
          models={orcaModels}
          disabled={running}
          onChange={(coordinator) => choose({ ...models, coordinator })}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={`${ids}-worker`}>{t('planner.execute.workerModel', 'Worker model')}</Label>
        <ModelMenu
          id={`${ids}-worker`}
          value={models.worker}
          models={orcaModels}
          disabled={running}
          onChange={(worker) => choose({ coordinator: models.coordinator, worker })}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={`${ids}-effort`}>{t('planner.execute.effort', 'Worker effort')}</Label>
        <EffortSelect
          id={`${ids}-effort`}
          models={orcaModels}
          worker={workerAgent}
          model={models.worker}
          disabled={running}
          value={models.effort ?? null}
          onChange={(effort) =>
            setModels(
              effort === null
                ? { coordinator: models.coordinator, worker: models.worker }
                : { ...models, effort }
            )
          }
        />
      </div>
    </div>
  )
}

export function ExecuteTask({
  task,
  planId,
  instructions,
  instructionsError,
  flows,
  onFinished
}: {
  task: Task
  planId: string | null
  instructions: Instructions | undefined
  instructionsError: string | undefined
  flows: PlannerFlows
  onFinished: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [running, setRunning] = useState(false)
  const [asking, setAsking] = useState<Asking | null>(null)
  const [result, setResult] = useState<ExecuteResult | null>(null)
  const [models, setModels] = useState<ExecuteModels>(loadModels)
  const [orcaModels, setOrcaModels] = useState<OrcaModels | undefined>(undefined)
  const [modelsError, setModelsError] = useState<string | null>(null)
  const [inOrca, setInOrca] = useState(false)

  useEffect(() => {
    let live = true
    void flows.orca.inside().then((inside) => live && setInOrca(inside))
    return () => {
      live = false
    }
  }, [flows])

  useEffect(() => {
    if (!open) {
      return
    }
    let live = true
    flows.orca.models().then(
      (loaded) => {
        if (live) {
          setOrcaModels(loaded)
          setModels((current) => withCatalogModels(current, loaded))
        }
      },
      (error: unknown) => live && setModelsError(errorMessage(error))
    )
    return () => {
      live = false
    }
  }, [open, flows])

  const block = executeBlockReason({ inOrca, instructions, planFound: planId !== null })
  const disabled = instructions === undefined || block !== null
  const prompt = buildCoordinatorPrompt({
    task: task.id,
    plan: planId ?? '',
    models,
    steps: instructions ? dispatchSteps(instructions) : []
  })

  const choose = (next: ExecuteModels): void => {
    setModels(next)
    saveModels(next)
  }

  const send = async (): Promise<void> => {
    setRunning(true)
    setResult(null)
    const askTargets: TargetPrompterPort['askTargets'] = (missing) =>
      new Promise((resolve) => setAsking({ missing, resolve }))
    if (planId === null) {
      setRunning(false)
      return
    }
    const reply = await flows.execute({
      id: task.id,
      planId,
      models,
      askTargets
    })
    setAsking(null)
    setRunning(false)
    if (reply.status === 'cancelled') {
      return
    }
    setResult(reply)
    if (reply.status === 'started') {
      toastOk(
        t('planner.execute.started', 'Coordinator started for {{value0}}', { value0: task.id })
      )
      onFinished()
    }
  }

  const trigger = (
    <Button
      type="button"
      size="toolbar"
      variant="outline"
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (disabled) {
          return
        }
        setResult(null)
        setOpen(true)
      }}
    >
      <Play className="size-3.5" aria-hidden />
      {t('planner.execute.button', 'Execute task')}
    </Button>
  )
  const reason = block
    ? t(block.tooltipKey, block.tooltipDefault)
    : instructionsError
      ? t('planner.execute.instructionsError', 'Cannot read instructions: {{value0}}', {
          value0: instructionsError
        })
      : null

  return (
    <>
      {reason ? (
        <Tooltip>
          <TooltipTrigger asChild>{trigger}</TooltipTrigger>
          <TooltipContent side="bottom">{reason}</TooltipContent>
        </Tooltip>
      ) : (
        trigger
      )}
      <Dialog open={open} onOpenChange={(next) => (running ? undefined : setOpen(next))}>
        {open ? (
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {t('planner.execute.title', 'Execute {{value0}}', { value0: task.id })}
              </DialogTitle>
              <DialogDescription>
                {t(
                  'planner.execute.description',
                  'Opens a coordinator agent terminal that runs the task on the worker model.'
                )}
              </DialogDescription>
            </DialogHeader>
            <ExecuteModelFields
              models={models}
              orcaModels={orcaModels}
              running={running}
              choose={choose}
              setModels={setModels}
            />
            {modelsError ? <DialogError>{modelsError}</DialogError> : null}
            <details className="rounded-md border border-border p-2">
              <summary className="cursor-pointer text-xs font-medium">
                {t('planner.execute.prompt', 'Prompt')}
              </summary>
              <pre className="scrollbar-sleek mt-2 max-h-48 overflow-auto text-xs break-words whitespace-pre-wrap">
                {prompt}
              </pre>
            </details>
            {asking ? <TargetsForm asking={asking} onDone={() => setAsking(null)} /> : null}
            <div role="status" aria-live="polite" className="flex flex-col gap-1 text-[13px]">
              {running && !asking ? (
                <p className="text-muted-foreground">{t('planner.execute.running', 'Running…')}</p>
              ) : null}
              {result?.status === 'started' ? (
                <p className="text-muted-foreground">
                  {t('planner.execute.coordinatorStarted', 'Coordinator started.')}
                </p>
              ) : null}
            </div>
            {result?.status === 'failed' ? <DialogError>{result.message}</DialogError> : null}
            <DialogFooter>
              <DialogCancel disabled={running}>{t('planner.execute.close', 'Close')}</DialogCancel>
              <Button
                type="button"
                size="sm"
                disabled={running || result?.status === 'started' || orcaModels === undefined}
                onClick={() => void send()}
              >
                {t('planner.execute.send', 'Send')}
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  )
}

function TargetsForm({
  asking,
  onDone
}: {
  asking: Asking
  onDone: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const [values, setValues] = useState<Partial<Record<TargetKey, string>>>({})
  const [save, setSave] = useState(false)
  const valid = asking.missing.every((k) => validTargetValue(values[k] ?? ''))
  const finish = (answer: Answer): void => {
    asking.resolve(answer)
    onDone()
  }
  return (
    <div
      role="group"
      aria-label={t('planner.execute.targets', 'Missing settings')}
      className="flex flex-col gap-2"
    >
      <p className="text-[13px] text-muted-foreground">
        {t('planner.execute.targetsMissing', 'These values are missing from the config.')}
      </p>
      {asking.missing.map((k) => (
        <div key={k} className="flex flex-col gap-1.5">
          <Label htmlFor={`${ids}-${k}`}>
            {k === 'repo'
              ? t('planner.execute.repository', 'Repository')
              : t('planner.execute.workerModel', 'Worker model')}
          </Label>
          <Input
            id={`${ids}-${k}`}
            autoComplete="off"
            value={values[k] ?? ''}
            onChange={(e) => setValues({ ...values, [k]: e.target.value })}
          />
        </div>
      ))}
      <div className="flex items-center gap-2">
        <Checkbox id={`${ids}-save`} checked={save} onCheckedChange={(v) => setSave(v === true)} />
        <Label htmlFor={`${ids}-save`} variant="control">
          {t('planner.execute.saveConfig', 'Save to config')}
        </Label>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => finish(null)}>
          {t('planner.execute.cancelTargets', 'Cancel')}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={!valid}
          onClick={() => finish({ ...values, save })}
        >
          {t('planner.execute.continue', 'Continue')}
        </Button>
      </div>
    </div>
  )
}
