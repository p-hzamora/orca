import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  LinkMode,
  PlanLink,
  SetLinkModeError
} from '../../../../../shared/planner/plan-link-mode'
import type { CliError, StepStatus } from '../../../../../shared/planner/planner-types'
import { readPlanFile, setLinkMode, showPlan, toCliError } from '../lib/planner-client'
import { buildLinkView, planLinksFromJson, type LinkView } from '../domain/link-view'

export type PlanViewSource =
  | { readonly kind: 'sealed'; readonly planId: string }
  | { readonly kind: 'file'; readonly planFile: string }

export type PlanViewTask = {
  readonly id: string
  readonly project?: string
  readonly steps: readonly { readonly id: string; readonly status: StepStatus }[]
}

export type PlanViewData = {
  readonly planId: string
  readonly sealed: boolean
  readonly tasks: readonly PlanViewTask[]
  readonly view: LinkView
  readonly links: readonly PlanLink[]
  readonly planFile: string | null
}

export type PlanViewError = CliError | { readonly code: SetLinkModeError; readonly message: string }

export type PlanViewState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly error: PlanViewError }
  | { readonly status: 'empty' }
  | { readonly status: 'ready'; readonly plan: PlanViewData }

async function loadSealed(planId: string): Promise<PlanViewState> {
  const plan = await showPlan(planId)
  const taskIds = plan.order.length > 0 ? plan.order : Object.keys(plan.tasks)
  if (taskIds.length === 0) {
    return { status: 'empty' }
  }
  const links = planLinksFromJson(plan.links)
  return {
    status: 'ready',
    plan: {
      planId: plan.id,
      sealed: !plan.open,
      tasks: taskIds.map((id) => ({
        id,
        ...(plan.tasks[id]?.project ? { project: plan.tasks[id].project } : {}),
        steps: Object.entries(plan.tasks[id]?.steps ?? {}).map(([stepId, step]) => ({
          id: stepId,
          status: step.status
        }))
      })),
      view: buildLinkView({ taskIds, links }),
      links,
      planFile: null
    }
  }
}

async function loadFile(planFile: string): Promise<PlanViewState> {
  const reply = await readPlanFile(planFile)
  if (!reply.ok) {
    return { status: 'error', error: { code: reply.error, message: reply.message } }
  }
  if (reply.taskIds.length === 0) {
    return { status: 'empty' }
  }
  return {
    status: 'ready',
    plan: {
      planId: reply.planId,
      sealed: reply.sealed,
      tasks: reply.taskIds.map((id) => ({ id, steps: [] })),
      view: buildLinkView({ taskIds: reply.taskIds, links: reply.links }),
      links: reply.links,
      planFile
    }
  }
}

/** One fetch per source; a slower earlier reply never overwrites a newer one. */
export function usePlanView(source: PlanViewSource): {
  readonly state: PlanViewState
  reload(): Promise<void>
} {
  const [state, setState] = useState<PlanViewState>({ status: 'loading' })
  const issued = useRef(0)
  const { kind } = source
  const ref = source.kind === 'sealed' ? source.planId : source.planFile

  const load = useCallback(async (): Promise<void> => {
    const ticket = ++issued.current
    try {
      const next = kind === 'sealed' ? await loadSealed(ref) : await loadFile(ref)
      if (issued.current === ticket) {
        setState(next)
      }
    } catch (error) {
      if (issued.current === ticket) {
        setState({ status: 'error', error: toCliError(error) })
      }
    }
  }, [kind, ref])

  useEffect(() => {
    void load()
    return () => {
      issued.current += 1
    }
  }, [load])

  return { state, reload: load }
}

export type ModeEdit = { readonly pending: boolean; readonly error: string | null }

/** Owns the pending and error state of a mode write; the shown mode is always the file's, after reload. */
export function useLinkModeEdit(args: {
  readonly planFile: string | null
  readonly sealed: boolean
  readonly onChanged: () => Promise<void>
}): {
  readonly edit: ModeEdit
  setMode(from: string, to: string, mode: LinkMode): Promise<boolean>
} {
  const { planFile, sealed, onChanged } = args
  const [edit, setEdit] = useState<ModeEdit>({ pending: false, error: null })

  const setMode = useCallback(
    async (from: string, to: string, mode: LinkMode): Promise<boolean> => {
      if (sealed || planFile === null) {
        return false
      }
      setEdit({ pending: true, error: null })
      try {
        const reply = await setLinkMode({ planFile, from, to, mode })
        if (!reply.ok) {
          setEdit({ pending: false, error: reply.message })
          return false
        }
        await onChanged()
        setEdit({ pending: false, error: null })
        return true
      } catch (error) {
        setEdit({ pending: false, error: toCliError(error).message })
        return false
      }
    },
    [planFile, sealed, onChanged]
  )

  return { edit, setMode }
}
