/** Security boundary: which orca-planner commands the renderer may run. Pure, used by the main process. */
import { isRecord, isStringList } from './planner-guards'
import type { CliError, FileEntry } from './planner-types'

const COMMANDS: ReadonlySet<string> = new Set([
  'task',
  'step',
  'decision',
  'workflow',
  'step-definition',
  'instructions',
  'plan',
  'orca',
  'import'
])
const FILE_NAME = /^\w[\w.-]{0,63}$/
const FILE_TOKEN = /^@file:(.+)$/
const ABSOLUTE_PATH = /^(\/|[A-Za-z]:[\\/]|\\\\)/
// Global options would let a caller point the CLI at another store or settings file.
const FORBIDDEN: ReadonlySet<string> = new Set(['--store', '--backend', '--env-file'])
// `import` may only read an uploaded `@file:` token, never an arbitrary path.
const IMPORT_FILE_OPTIONS: ReadonlySet<string> = new Set(['--path', '--diagram'])
const IMPORT_FLAGS: ReadonlySet<string> = new Set(['--dry-run', '--yes', '--no-wait'])
const IMPORT_VALUES: Readonly<Record<string, RegExp>> = {
  '--model': /^[\w.-]{1,64}$/,
  '--placement': /^(child|current|top-level)$/,
  '--timeout': /^\d{1,4}$/,
  '--result': /^rd-[a-z0-9_]{8}$/,
  '--id': /^[^-].*$/s,
  '--name': /^[^-].*$/s
}

export type CliRequestCheck =
  | { ok: true; argv: string[]; files: Record<string, FileEntry>; project?: string }
  | { ok: false; error: CliError }

function refuse(message: string): CliRequestCheck {
  return { ok: false, error: { code: 'bridge_error', message } }
}

function isFileEntry(value: unknown): value is FileEntry {
  if (typeof value === 'string') {
    return true
  }
  return isRecord(value) && Object.keys(value).length === 1 && typeof value.base64 === 'string'
}

function importProblem(argv: readonly string[]): string | null {
  const rest = argv.slice(1)
  let hasResult = false
  let hasInput = false
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]
    const eq = arg.indexOf('=')
    const option = eq === -1 ? arg : arg.slice(0, eq)
    const value = eq === -1 ? rest[i + 1] : arg.slice(eq + 1)
    if (IMPORT_FLAGS.has(arg)) {
      continue
    }
    if (IMPORT_FILE_OPTIONS.has(option)) {
      if (value === undefined || !FILE_TOKEN.test(value)) {
        return `${option} must name an uploaded file (@file:NAME).`
      }
      hasInput = true
      if (eq === -1) {
        i++
      }
      continue
    }
    const pattern = IMPORT_VALUES[option]
    if (pattern) {
      if (value === undefined || value.startsWith('-') || !pattern.test(value)) {
        return `${option} has a value the UI may not pass.`
      }
      if (option === '--result') {
        hasResult = true
      }
      if (eq === -1) {
        i++
      }
      continue
    }
    return `import does not accept '${arg}' from the UI.`
  }
  return hasResult && hasInput ? '--result cannot be combined with --path or --diagram.' : null
}

/** Validates an untrusted request; never throws. */
export function checkCliRequest(req: unknown): CliRequestCheck {
  if (!isRecord(req)) {
    return refuse('Send an object.')
  }
  const { argv: args, files, project } = req
  if (!isStringList(args) || args.length === 0) {
    return refuse('argv must be a non-empty list of strings.')
  }
  if (!COMMANDS.has(args[0])) {
    return refuse(`Unknown command group '${args[0]}'.`)
  }
  const flag = args.find((a) => FORBIDDEN.has(a.split('=')[0]))
  if (flag) {
    return refuse(`${flag} is not allowed from the UI.`)
  }
  const checkedFiles: Record<string, FileEntry> = {}
  if (files !== undefined) {
    if (!isRecord(files)) {
      return refuse('files must be an object.')
    }
    for (const [name, entry] of Object.entries(files)) {
      if (!FILE_NAME.test(name) || !isFileEntry(entry)) {
        return refuse(`Bad file '${name}'.`)
      }
      checkedFiles[name] = entry
    }
  }
  if (args[0] === 'import') {
    const problem = importProblem(args)
    if (problem) {
      return refuse(problem)
    }
  }
  for (const arg of args) {
    const match = FILE_TOKEN.exec(arg)
    if (match && !Object.hasOwn(checkedFiles, match[1])) {
      return refuse(`${arg} names no uploaded file.`)
    }
  }
  if (project !== undefined && (typeof project !== 'string' || !ABSOLUTE_PATH.test(project))) {
    return refuse('project must be an absolute path.')
  }
  return {
    ok: true,
    argv: args,
    files: checkedFiles,
    ...(project === undefined ? {} : { project })
  }
}
