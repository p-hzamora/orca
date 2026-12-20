/** Folder dialogs and `store import` for the Planner page; the import source never travels as renderer text. */
import path from 'node:path'
import { showSingleFlightOpenDialog } from '../dialogs/single-flight-open-dialog'
import type {
  PlannerSettings,
  StoreImportClash,
  StoreImportMode,
  StoreImportReply,
  StoreImportResult
} from '../../../shared/planner/planner-channels'
import { isRecord } from '../../../shared/planner/planner-guards'
import type { CliError } from '../../../shared/planner/planner-types'
import { runCheckedPlannerCli } from './planner-cli'

const IMPORT_MODES: ReadonlySet<string> = new Set(['preview', 'apply', 'apply-skip-clashes'])

// The one folder the user chose in the import dialog; apply may only name it.
let lastPicked: string | null = null

export function isStoreImportMode(value: unknown): value is StoreImportMode {
  return typeof value === 'string' && IMPORT_MODES.has(value)
}

/** A native folder dialog; null when the user cancels. */
export async function pickPlannerFolder(defaultPath?: string): Promise<string | null> {
  const picked = await showSingleFlightOpenDialog({
    properties: ['openDirectory', 'createDirectory'],
    defaultPath
  })
  return picked.canceled ? null : (picked.filePaths[0] ?? null)
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function projectOf(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

function clashesOf(value: unknown): StoreImportClash[] {
  if (!Array.isArray(value)) {
    return []
  }
  return value.filter(isRecord).map((c) => ({
    id: typeof c.id === 'string' ? c.id : '',
    sourceProject: projectOf(c.source_project),
    existingProject: projectOf(c.existing_project)
  }))
}

function resultOf(
  from: string,
  mode: StoreImportMode,
  counts: Record<string, unknown>,
  clashes: StoreImportClash[],
  applied: boolean
): StoreImportResult {
  return {
    from,
    mode,
    imported: count(counts.plans_new),
    alreadyThere: count(counts.plans_unchanged),
    clashes,
    applied
  }
}

function importArgv(from: string, mode: StoreImportMode): string[] {
  const argv = ['store', 'import', '--from', from]
  if (mode !== 'preview') {
    argv.push('--yes')
  }
  if (mode === 'apply-skip-clashes') {
    argv.push('--skip-clashes')
  }
  return argv
}

function importError(code: string, message: string): StoreImportReply {
  const error: CliError = { code, message }
  return { ok: false, error }
}

/**
 * Previews or applies `store import`. `from === null` opens the dialog and previews the pick;
 * a path must be the one main picked last, so the renderer cannot point the import elsewhere.
 */
export async function importPlannerStore(
  req: { from: string | null; mode: StoreImportMode },
  settings: PlannerSettings
): Promise<StoreImportReply> {
  let from: string
  let mode = req.mode
  if (req.from === null) {
    const picked = await pickPlannerFolder()
    if (picked === null) {
      return importError('import_cancelled', 'No folder was chosen.')
    }
    lastPicked = picked
    from = picked
    mode = 'preview'
  } else if (lastPicked !== null && path.resolve(req.from) === path.resolve(lastPicked)) {
    from = lastPicked
  } else {
    return importError('import_not_picked', 'Choose the folder again.')
  }
  const reply = await runCheckedPlannerCli({ argv: importArgv(from, mode), files: {} }, settings)
  if (reply.ok) {
    const counts = isRecord(reply.value) ? reply.value : {}
    return { ok: true, value: resultOf(from, mode, counts, [], mode !== 'preview') }
  }
  const metadata = reply.error.metadata ?? {}
  if (mode === 'preview' && typeof metadata.plans_new === 'number') {
    return { ok: true, value: resultOf(from, mode, metadata, clashesOf(metadata.clashes), false) }
  }
  if (reply.error.code === 'store_clash' && mode === 'preview') {
    return { ok: true, value: resultOf(from, mode, {}, clashesOf(metadata.clashes), false) }
  }
  return { ok: false, error: reply.error }
}
