import { errorMessage } from '#shared/errors/error-message'
import { useEffect, useId, useRef, useState } from 'react'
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { SubmitButton } from '../ui/SubmitButton'
import type { OrcaModels } from '#shared/planner/planner-channels'
import type { ExecuteModels, TargetKey, TargetPrompterPort } from '#shared/planner/planner-ports'
import { DefaultAgentFields } from '../agents'
import { loadModels, saveModels } from '../lib/execute-models'
import { usePlanBindings } from '../lib/plan-bindings'
import { projectLabel } from '../lib/project-label'
import { toastOk } from '../lib/toasts'
import { findWorkspace, useLocalWorkspaces } from '../lib/use-local-workspaces'
import { withCatalogModels } from '../agents/agent-models'
import {
  buildCoordinatorPrompt,
  executeBlockReason,
  validTargetValue,
  type Instructions
} from './execute'
import type { ExecuteResult } from './execute-flow'
import type { PlannerFlows } from './flows'
import { agentsOf, executeModelsOf, type PlanAgents } from './plan-agents'

type Answer = Awaited<ReturnType<TargetPrompterPort['askTargets']>>
type Asking = {
  missing: TargetKey[]
  project: string | undefined
  resolve: (answer: Answer) => void
}

export function ExecutePlan({
  planId,
  agents,
  projects,
  instructions,
  instructionsError,
  flows,
  onFinished
}: {
  planId: string
  /** The plan's stored default agents. */
  agents: PlanAgents
  /** The project folders of the plan's tasks, in plan order. */
  projects: readonly string[]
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
  const [models, setModels] = useState<ExecuteModels>(() => executeModelsOf(agents, loadModels()))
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

  const agentsRef = useRef(agents)
  useEffect(() => {
    agentsRef.current = agents
  }, [agents])

  useEffect(() => {
    if (!open) {
      return
    }
    let live = true
    flows.orca.models().then(
      (loaded) => {
        if (live) {
          setOrcaModels(loaded)
          // Only a remembered model may be swapped; the plan's own choice stays as stored.
          setModels((current) => {
            const listed = withCatalogModels(current, loaded)
            const { coordinator, worker } = agentsRef.current
            return {
              ...current,
              coordinator: coordinator ? current.coordinator : listed.coordinator,
              worker: worker ? current.worker : listed.worker
            }
          })
        }
      },
      (error: unknown) => live && setModelsError(errorMessage(error))
    )
    return () => {
      live = false
    }
  }, [open, flows])

  const block = executeBlockReason({ inOrca, instructions })
  const disabled = instructions === undefined || block !== null
  const prompt = buildCoordinatorPrompt(planId)

  const choose = (next: ExecuteModels): void => {
    setModels(next)
    saveModels(next)
  }

  const send = async (): Promise<void> => {
    setRunning(true)
    setResult(null)
    const askTargets: TargetPrompterPort['askTargets'] = (missing, project) =>
      new Promise((resolve) => setAsking({ missing, project, resolve }))
    const reply = await flows.execute({
      planId,
      models,
      saved: agents,
      projects,
      askTargets
    })
    setAsking(null)
    setRunning(false)
    if (reply.status === 'cancelled') {
      return
    }
    setResult(reply)
    // A failed start may still have saved the agents, so the plan is read again either way.
    onFinished()
    if (reply.status === 'started') {
      toastOk(
        t('planner.execute.started', 'Coordinator started for {{value0}}', { value0: planId })
      )
    }
  }

  const trigger = (
    <Button
      type="button"
      size="toolbar"
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (disabled) {
          return
        }
        setResult(null)
        setModels(executeModelsOf(agents, loadModels()))
        setOpen(true)
      }}
    >
      <Play className="size-3.5" aria-hidden />
      {t('planner.execute.planButton', 'Execute plan')}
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
                {t('planner.execute.title', 'Execute {{value0}}', { value0: planId })}
              </DialogTitle>
              <DialogDescription>
                {t(
                  'planner.execute.agentsDescription',
                  'Opens a coordinator agent terminal that runs the plan’s tasks. Send saves these agents as the plan’s defaults.'
                )}
              </DialogDescription>
            </DialogHeader>
            <DefaultAgentFields
              {...agentsOf(models)}
              required
              disabled={running}
              onChange={({ coordinator, worker }) =>
                choose(executeModelsOf({ coordinator, worker }, models))
              }
            />
            <ExecutePlace planId={planId} projects={projects} />
            {instructions?.stopped ? (
              <p className="text-[13px]">
                {t('planner.execute.resumes', 'This plan is stopped. Send resumes it.')}
              </p>
            ) : null}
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
              <SubmitButton
                type="button"
                size="sm"
                disabled={running || result?.status === 'started' || orcaModels === undefined}
                onClick={() => void send()}
              >
                {t('planner.execute.send', 'Send')}
              </SubmitButton>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  )
}

/** Where Send opens the coordinator, and the projects its workers cannot reach from there. */
function ExecutePlace({
  planId,
  projects
}: {
  planId: string
  projects: readonly string[]
}): React.JSX.Element | null {
  const t = useTranslate()
  const bound = usePlanBindings().find((b) => b.plan === planId)?.worktree
  const workspaces = useLocalWorkspaces()
  const workspace = bound === undefined ? undefined : findWorkspace(workspaces, bound)
  if (!workspace) {
    return null
  }
  const outside = projects.filter((p) => !workspace.projectPaths.includes(p))
  return (
    <div className="flex flex-col gap-1 text-[13px]">
      <p>
        {t('planner.execute.inWorkspace', 'Runs in workspace {{workspace}}.', {
          workspace: workspace.name
        })}
      </p>
      {outside.length > 0 ? (
        <p className="text-muted-foreground">
          {t(
            'planner.execute.outsideWorkspace',
            'Tasks of {{projects}} belong to another project, so their steps cannot run in this workspace.',
            { projects: outside.map(projectLabel).join(', ') }
          )}
        </p>
      ) : null}
    </div>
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
      {asking.project ? (
        <div className="flex items-center gap-2" title={asking.project}>
          <Checkbox
            id={`${ids}-save`}
            checked={save}
            onCheckedChange={(v) => setSave(v === true)}
          />
          <Label htmlFor={`${ids}-save`} variant="control">
            {t('planner.execute.saveConfig', 'Save to config')}
          </Label>
        </div>
      ) : null}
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
