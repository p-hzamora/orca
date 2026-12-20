/** The renderer's single door to orca-planner: `window.api.planner.run` over IPC, with every call recorded for the developer log. */
import type {
  CallRecord,
  CliError,
  FileEntry,
  ImageImportResult,
  ImageReadReply,
  Plan,
  RunOptions
} from '../../../../../shared/planner/planner-types'
import type {
  ReadPlanFileReply,
  SetLinkModeReply,
  SetLinkModeRequest
} from '../../../../../shared/planner/plan-link-mode'
import { translate } from '@/i18n/i18n'
import { pushCall } from './call-log'

export class CliFailure extends Error {
  readonly error: CliError
  constructor(error: CliError) {
    super(error.message)
    this.error = error
  }
}

/** Any thrown value as a CliError. */
export function toCliError(error: unknown): CliError {
  return error instanceof CliFailure ? error.error : { code: 'network', message: String(error) }
}

let nextId = 1

/** The call log keeps text documents; a binary file is shown as its size only. */
function loggedFiles(
  files: Record<string, FileEntry> | undefined
): Record<string, string> | undefined {
  if (!files) {
    return undefined
  }
  return Object.fromEntries(
    Object.entries(files).map(([name, entry]): [string, string] => [
      name,
      typeof entry === 'string' ? entry : `[binary file, ${base64Bytes(entry.base64)} bytes]`
    ])
  )
}

function base64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding)
}

/** Run one command; resolves with its result, rejects with CliFailure carrying the error. */
export async function run<T>(args: string[], options: RunOptions = {}): Promise<T> {
  const { files, quiet = false, project } = options
  const record: Omit<CallRecord, 'ok' | 'ms' | 'result' | 'error'> = {
    id: nextId++,
    argv: ['orca-planner', ...(project ? ['--project', project] : []), ...args],
    at: new Date().toISOString(),
    write: args.includes('--yes'),
    files: loggedFiles(files)
  }
  let reply: Awaited<ReturnType<typeof window.api.planner.run>>
  try {
    reply = await window.api.planner.run({ argv: args, files, ...(project ? { project } : {}) })
  } catch (error) {
    const failure: CliError = { code: 'bridge_error', message: String(error) }
    pushCall({ ...record, ok: false, ms: 0, error: failure })
    throw new CliFailure(failure)
  }
  if (!quiet || !reply.ok) {
    pushCall({
      ...record,
      ok: reply.ok,
      ms: reply.ms,
      result: reply.ok ? reply.value : undefined,
      error: reply.ok ? undefined : reply.error
    })
  }
  if (!reply.ok) {
    throw new CliFailure(reply.error)
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the caller names the result type of the command it runs; the CLI envelope is untyped JSON.
  return reply.value as T
}

/** The largest image the CLI imports (5 MiB). */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

export type ImportProgress = { attempt: number; elapsedMs: number }

export type ImportImageOptions = {
  onProgress?: (progress: ImportProgress) => void
  signal?: AbortSignal
  pollMs?: number
  timeoutMs?: number
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  now?: () => number
}

/** Start an Orca worker reading the image (`import --no-wait`); resolves with a handle to poll. */
export function startImageRead(file: { name: string; base64: string }): Promise<ImageReadReply> {
  return run<ImageReadReply>(
    ['import', '--path', '@file:image', '--name', file.name, '--dry-run', '--no-wait'],
    { files: { image: { base64: file.base64 } } }
  )
}

/** Ask once how a started read is going. A failed read rejects with the CLI's error. */
export function pollImageRead(handle: string): Promise<ImageReadReply> {
  return run<ImageReadReply>(['import', '--result', handle], { quiet: true })
}

function abortError(): DOMException {
  return new DOMException('The import was cancelled.', 'AbortError')
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError())
      return
    }
    const onAbort = (): void => {
      clearTimeout(timer)
      reject(abortError())
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** Extract a workflow from an image without saving anything: start a worker, then poll until it is done. */
export async function importImagePreview(
  file: { name: string; base64: string },
  options: ImportImageOptions = {}
): Promise<ImageImportResult> {
  const {
    onProgress,
    signal,
    pollMs = 2000,
    timeoutMs = 300_000,
    sleep = defaultSleep,
    now = Date.now
  } = options
  if (signal?.aborted) {
    throw abortError()
  }
  const began = now()
  let reply = await startImageRead(file)
  let attempt = 0
  while (reply.status !== 'done' || !reply.diagram) {
    if (!reply.handle) {
      throw new CliFailure({
        code: 'error',
        message: translate('planner.import.noHandle', 'The planner returned no read handle.')
      })
    }
    if (now() - began >= timeoutMs) {
      throw new CliFailure({
        code: 'vision_worker_timeout',
        message: translate(
          'planner.import.timeout',
          'The Orca worker did not finish reading the image within {{value0}} seconds.',
          { value0: timeoutMs / 1000 }
        ),
        next_steps: [
          translate('planner.import.retryHint', 'Try again, or use a smaller or clearer image.'),
          translate('planner.import.checkWorker', 'Check the worker in the Orca workspace.')
        ]
      })
    }
    await sleep(pollMs, signal)
    if (signal?.aborted) {
      throw abortError()
    }
    attempt += 1
    reply = await pollImageRead(reply.handle)
    if (reply.status !== 'done' || !reply.diagram) {
      onProgress?.({ attempt, elapsedMs: now() - began })
    }
  }
  return reply.diagram
}

/** Save the (edited) canonical mermaid of an import as a draft workflow with placeholder steps. */
export function importImageSave(
  mermaid: string,
  id: string,
  sourceName: string
): Promise<ImageImportResult> {
  return run<ImageImportResult>(
    ['import', '--diagram', '@file:diagram.mmd', '--name', sourceName, '--id', id, '--yes'],
    { files: { 'diagram.mmd': mermaid } }
  )
}

/** `plan show`: the plan's tasks, their steps and the links between them. */
export function showPlan(planId: string): Promise<Plan> {
  return run<Plan>(['plan', 'show', planId], { quiet: true })
}

/** Reads the links of an uncompiled plan file through the main process. */
export function readPlanFile(planFile: string): Promise<ReadPlanFileReply> {
  return window.api.planner.readPlanFile(planFile)
}

/** Rewrites one link's mode in an uncompiled plan file. */
export function setLinkMode(req: SetLinkModeRequest): Promise<SetLinkModeReply> {
  return window.api.planner.setLinkMode(req)
}
