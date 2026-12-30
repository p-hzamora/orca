/** Orca side of "Stop plan": stops the workers and closes the coordinator terminals. */
import { randomUUID } from 'node:crypto'
import { errorMessage } from '#shared/errors/error-message'
import {
  isHelperStopDone,
  type WorkerStopReceipt
} from '#shared/orchestration/workers/orchestration-worker-stop-receipt'
import { isRecord } from '#shared/planner/planner-guards'
import type { CoordinatorClose, WorkerStop } from '#shared/planner/planner-ports'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { readPlanTerminals } from './planner-bindings'
import { forgetCoordinators, readCoordinators } from './planner-coordinators'
import { callOrca } from './planner-orca'

const MAX_TERMINALS = 10_000

function toWorkerStop(receipt: WorkerStopReceipt): WorkerStop {
  const { dispatchId, state, alreadySettled } = receipt
  const helpersDone =
    receipt.helperStopError === undefined && (receipt.helpers ?? []).every(isHelperStopDone)
  if (helpersDone && alreadySettled && state === 'succeeded') {
    return { dispatchId, outcome: 'finished' }
  }
  if (helpersDone && (alreadySettled || state === 'stopped')) {
    return { dispatchId, outcome: 'stopped' }
  }
  const message = receipt.helperStopError ?? receipt.lastError ?? receipt.reason
  return { dispatchId, outcome: 'unconfirmed', ...(message ? { message } : {}) }
}

/** One worker that cannot be stopped is reported and never keeps the others running. */
export function stopOrcaWorkers(
  runtime: OrcaRuntimeService,
  dispatchIds: readonly string[]
): Promise<WorkerStop[]> {
  return Promise.all(
    dispatchIds.map(async (dispatch): Promise<WorkerStop> => {
      try {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the RPC's handler is typed Promise<WorkerStopReceipt>.
        const receipt = (await callOrca(
          runtime,
          'orchestration.workerStop',
          { dispatch },
          randomUUID()
        )) as WorkerStopReceipt
        return toWorkerStop(receipt)
      } catch (error) {
        return { dispatchId: dispatch, outcome: 'unconfirmed', message: errorMessage(error) }
      }
    })
  )
}

type OpenTerminal = { handle: string; tabId: string }

async function openTerminals(runtime: OrcaRuntimeService): Promise<OpenTerminal[]> {
  const listed = await callOrca(runtime, 'terminal.list', {
    limit: MAX_TERMINALS,
    includePreview: false,
    includeVisualLayouts: false
  })
  const terminals = isRecord(listed) && Array.isArray(listed.terminals) ? listed.terminals : []
  return terminals.flatMap((t: unknown) =>
    isRecord(t) && typeof t.handle === 'string' && typeof t.tabId === 'string'
      ? [{ handle: t.handle, tabId: t.tabId }]
      : []
  )
}

/** The coordinators the page opened, and those `orca start` opened for the plan or a task. */
async function findCoordinators(
  runtime: OrcaRuntimeService,
  planId: string,
  store: string
): Promise<{ saved: readonly string[]; known: boolean; open: readonly OpenTerminal[] }> {
  const saved = await readCoordinators(planId, store)
  const started = await readPlanTerminals(store, planId)
  if (saved.length === 0 && started.length === 0) {
    return { saved: [], known: false, open: [] }
  }
  const handles = new Set([...saved.map((t) => t.handle), ...started])
  const tabs = new Set(saved.flatMap((t) => t.tabId ?? []))
  const open = (await openTerminals(runtime)).filter(
    (t) => handles.has(t.handle) || tabs.has(t.tabId)
  )
  return { saved: saved.map((t) => t.handle), known: true, open }
}

export async function isOrcaCoordinatorOpen(
  runtime: OrcaRuntimeService,
  planId: string,
  store: string
): Promise<boolean> {
  return (await findCoordinators(runtime, planId, store)).open.length > 0
}

export async function closeOrcaCoordinators(
  runtime: OrcaRuntimeService,
  planId: string,
  store: string
): Promise<CoordinatorClose> {
  const { saved, known, open } = await findCoordinators(runtime, planId, store)
  if (!known) {
    return 'unknown'
  }
  for (const { handle } of open) {
    await callOrca(runtime, 'terminal.close', { terminal: handle })
  }
  await forgetCoordinators(planId, new Set(saved))
  return open.length > 0 ? 'closed' : 'not-running'
}
