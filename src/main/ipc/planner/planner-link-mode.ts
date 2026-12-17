/** Reads a plan file's links and rewrites one link's `mode`, only inside the project folder. */
import { readFile, realpath, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { ipcMain } from 'electron'
import { showSingleFlightOpenDialog } from '../dialogs/single-flight-open-dialog'
import {
  readLinksFromText,
  setLinkModeInText,
  type ReadPlanFileReply,
  type SetLinkModeError,
  type SetLinkModeReply,
  type SetLinkModeRequest
} from '../../../shared/planner/plan-link-mode'
import { PLANNER_CHANNELS } from '../../../shared/planner/planner-channels'
import { isRecord } from '../../../shared/planner/planner-guards'
import { runPlannerCli } from './planner-cli'
import { readPlannerSettings } from './planner-config'

/** Whether the plan with this id is compiled: sealed plans keep their links. */
export type IsPlanSealed = (planId: string) => Promise<boolean>

type Failure = { readonly ok: false; readonly error: SetLinkModeError; readonly message: string }

const MESSAGES: Record<SetLinkModeError, string> = {
  plan_sealed: 'Plan is sealed, so its links cannot change.',
  outside_project: 'The plan file is outside the project folder.',
  link_not_found: 'The plan file has no link between these tasks.',
  invalid_file: 'The file is not a plan file with a links list.',
  unreadable: 'The plan file cannot be read.',
  write_failed: 'The plan file could not be written without changing other lines.'
}

function failure(error: SetLinkModeError): Failure {
  return { ok: false, error, message: MESSAGES[error] }
}

/** A plan the store does not know is still open; any other failure is reported, not guessed. */
async function sealedByCli(planId: string): Promise<boolean> {
  const reply = await runPlannerCli({ argv: ['plan', 'show', planId] }, await readPlannerSettings())
  if (reply.ok) {
    return isRecord(reply.value) && reply.value.open === false
  }
  if (reply.error.code === 'unknown_plan') {
    return false
  }
  throw new Error(reply.error.message)
}

async function resolveInside(
  planFile: string,
  projectFolder: string | null
): Promise<string | Failure> {
  if (projectFolder === null || !path.isAbsolute(planFile)) {
    return failure('outside_project')
  }
  try {
    const [file, root] = await Promise.all([realpath(planFile), realpath(projectFolder)])
    const relative = path.relative(root, file)
    return relative === '' || relative.startsWith('..') || path.isAbsolute(relative)
      ? failure('outside_project')
      : file
  } catch {
    return failure('unreadable')
  }
}

async function readText(file: string): Promise<string | Failure> {
  try {
    return await readFile(file, 'utf8')
  } catch {
    return failure('unreadable')
  }
}

async function sealedState(planId: string, isSealed: IsPlanSealed): Promise<boolean | Failure> {
  try {
    return await isSealed(planId)
  } catch {
    return failure('unreadable')
  }
}

export async function readPlanFile(
  planFile: string,
  projectFolder: string | null,
  isSealed: IsPlanSealed = sealedByCli
): Promise<ReadPlanFileReply> {
  const file = await resolveInside(planFile, projectFolder)
  if (typeof file !== 'string') {
    return file
  }
  const text = await readText(file)
  if (typeof text !== 'string') {
    return text
  }
  const parsed = readLinksFromText(text)
  if (!parsed.ok) {
    return failure('invalid_file')
  }
  const sealed = await sealedState(parsed.planId, isSealed)
  if (typeof sealed !== 'boolean') {
    return sealed
  }
  return { ok: true, planId: parsed.planId, taskIds: parsed.taskIds, links: parsed.links, sealed }
}

async function writeAtomic(file: string, text: string): Promise<boolean> {
  const temp = `${file}.${process.pid}.tmp`
  try {
    await writeFile(temp, text, 'utf8')
    await rename(temp, file)
    return true
  } catch {
    await rm(temp, { force: true })
    return false
  }
}

export async function setLinkMode(
  req: SetLinkModeRequest,
  projectFolder: string | null,
  isSealed: IsPlanSealed = sealedByCli
): Promise<SetLinkModeReply> {
  const file = await resolveInside(req.planFile, projectFolder)
  if (typeof file !== 'string') {
    return file
  }
  const text = await readText(file)
  if (typeof text !== 'string') {
    return text
  }
  const parsed = readLinksFromText(text)
  if (!parsed.ok) {
    return failure('invalid_file')
  }
  const sealed = await sealedState(parsed.planId, isSealed)
  if (typeof sealed !== 'boolean') {
    return sealed
  }
  if (sealed) {
    return failure('plan_sealed')
  }
  const edited = setLinkModeInText(text, req.from, req.to, req.mode)
  if (!edited.ok) {
    return failure(edited.error)
  }
  if (edited.text === text) {
    return { ok: true, changed: false }
  }
  return (await writeAtomic(file, edited.text))
    ? { ok: true, changed: true }
    : failure('write_failed')
}

function isLinkRequest(value: unknown): value is SetLinkModeRequest {
  return (
    isRecord(value) &&
    typeof value.planFile === 'string' &&
    typeof value.from === 'string' &&
    typeof value.to === 'string' &&
    (value.mode === 'after-output' || value.mode === 'after-task')
  )
}

/** The project folder comes from the planner settings in main, never from the renderer. */
export function registerPlannerLinkModeHandler(deps: {
  getProjectFolder: () => Promise<string | null>
}): void {
  ipcMain.handle(PLANNER_CHANNELS.pickPlanFile, async (): Promise<string | null> => {
    const picked = await showSingleFlightOpenDialog({
      properties: ['openFile'],
      defaultPath: (await deps.getProjectFolder()) ?? undefined,
      filters: [{ name: 'Plan', extensions: ['yaml', 'yml'] }]
    })
    return picked.canceled ? null : (picked.filePaths[0] ?? null)
  })
  ipcMain.handle(PLANNER_CHANNELS.readPlanFile, async (_event, planFile: unknown) =>
    typeof planFile === 'string'
      ? readPlanFile(planFile, await deps.getProjectFolder())
      : failure('invalid_file')
  )
  ipcMain.handle(PLANNER_CHANNELS.setLinkMode, async (_event, req: unknown) =>
    isLinkRequest(req) ? setLinkMode(req, await deps.getProjectFolder()) : failure('invalid_file')
  )
}
