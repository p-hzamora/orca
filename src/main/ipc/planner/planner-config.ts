/** Planner settings (CLI path, project folder, dev mode, execute models) and the `[orca]` table of the project's planner config. */
import { app } from 'electron'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  DEFAULT_PLANNER_CLI_PATH,
  type PlannerSettings
} from '../../../shared/planner/planner-channels'
import type { TargetConfig } from '../../../shared/planner/planner-ports'

type TargetKey = 'repo' | 'model'

const KEYS: readonly TargetKey[] = ['repo', 'model']
const TABLE = /^\s*\[\s*orca\s*\]\s*(#.*)?$/
const ANY_TABLE = /^\s*\[/
const KEY_LINE = /^\s*(repo|model|agent)\s*=\s*(.*)$/

const DEFAULT_SETTINGS: PlannerSettings = {
  cliPath: DEFAULT_PLANNER_CLI_PATH,
  projectFolder: null,
  devMode: false,
  executeModels: null
}

function settingsFile(): string {
  return path.join(app.getPath('userData'), 'planner', 'settings.json')
}

function isModels(value: unknown): value is { coordinator: string; worker: string } {
  const v = value as { coordinator?: unknown; worker?: unknown } | null
  return typeof v?.coordinator === 'string' && typeof v?.worker === 'string'
}

/** Keeps only well-typed fields, so a hand-edited file cannot feed the CLI runner a bad value. */
function normalize(raw: unknown): PlannerSettings {
  const v = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  return {
    cliPath:
      typeof v.cliPath === 'string' && v.cliPath.trim() !== ''
        ? v.cliPath.trim()
        : DEFAULT_SETTINGS.cliPath,
    projectFolder:
      typeof v.projectFolder === 'string' && v.projectFolder.trim() !== ''
        ? v.projectFolder.trim()
        : null,
    devMode: v.devMode === true,
    executeModels: isModels(v.executeModels) ? v.executeModels : null
  }
}

export async function readPlannerSettings(): Promise<PlannerSettings> {
  try {
    return normalize(JSON.parse(await readFile(settingsFile(), 'utf8')))
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export async function writePlannerSettings(
  patch: Partial<PlannerSettings>
): Promise<PlannerSettings> {
  const next = normalize({ ...(await readPlannerSettings()), ...patch })
  const file = settingsFile()
  await mkdir(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  await writeFile(tmp, JSON.stringify(next, null, 2))
  await rename(tmp, file)
  return next
}

function orcaTable(lines: string[]): { start: number; end: number } | null {
  const start = lines.findIndex((line) => TABLE.test(line))
  if (start === -1) {
    return null
  }
  let end = lines.length
  for (let i = start + 1; i < lines.length; i += 1) {
    if (ANY_TABLE.test(lines[i])) {
      end = i
      break
    }
  }
  return { start, end }
}

/** The value of a TOML basic ("...") or literal ('...') string, or undefined for anything else. */
function stringValue(raw: string): string | undefined {
  const text = raw.trim()
  if (text.startsWith("'")) {
    const close = text.indexOf("'", 1)
    return close > 0 ? text.slice(1, close) : undefined
  }
  if (!text.startsWith('"')) {
    return undefined
  }
  const escapes: Record<string, string> = { '"': '"', '\\': '\\', n: '\n', t: '\t', r: '\r' }
  let value = ''
  for (let i = 1; i < text.length; i += 1) {
    const char = text[i]
    if (char === '"') {
      return value
    }
    if (char !== '\\') {
      value += char
      continue
    }
    i += 1
    const next = text[i]
    if (next === undefined || !(next in escapes)) {
      return undefined
    }
    value += escapes[next]
  }
  return undefined
}

function basicString(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

export function parseOrcaTable(toml: string): TargetConfig {
  const lines = toml.split(/\r?\n/)
  const table = orcaTable(lines)
  if (!table) {
    return {}
  }
  const config: { repo?: string; model?: string } = {}
  for (const line of lines.slice(table.start + 1, table.end)) {
    const match = KEY_LINE.exec(line)
    if (!match || match[1] === 'agent') {
      continue
    }
    const value = stringValue(match[2])
    if (value !== undefined && value !== '') {
      config[match[1] as TargetKey] = value
    }
  }
  return config
}

/** Rewrites only `repo` and `model` inside `[orca]`, keeping every other byte; a legacy `agent` line becomes `model`. */
export function writeOrcaTable(toml: string, v: Required<TargetConfig>): string {
  const newline = toml.includes('\r\n') ? '\r\n' : '\n'
  const lines = toml.split(/\r?\n/)
  const endings = [...(toml.match(/\r?\n/g) ?? []), '']
  const table = orcaTable(lines)
  if (!table) {
    const block = ['[orca]', ...KEYS.map((key) => `${key} = ${basicString(v[key])}`)].join(newline)
    if (toml === '') {
      return `${block}${newline}`
    }
    return `${toml}${toml.endsWith('\n') ? '' : newline}${block}${newline}`
  }
  const lineOf = (key: string): number =>
    lines.findIndex(
      (line, i) => i > table.start && i < table.end && KEY_LINE.exec(line)?.[1] === key
    )
  const missing: TargetKey[] = []
  for (const key of KEYS) {
    let index = lineOf(key)
    if (index < 0 && key === 'model') {
      index = lineOf('agent')
    }
    if (index >= 0) {
      const indent = /^\s*/.exec(lines[index])?.[0] ?? ''
      lines[index] = `${indent}${key} = ${basicString(v[key])}`
    } else {
      missing.push(key)
    }
  }
  if (missing.length > 0) {
    let at = table.end
    while (at > table.start + 1 && lines[at - 1].trim() === '') {
      at -= 1
    }
    lines.splice(at, 0, ...missing.map((key) => `${key} = ${basicString(v[key])}`))
    endings.splice(endings[at - 1] === '' ? at - 1 : at, 0, ...missing.map(() => newline))
  }
  return lines.map((line, i) => line + endings[i]).join('')
}

async function configFile(): Promise<string> {
  const { projectFolder } = await readPlannerSettings()
  if (!projectFolder) {
    throw new Error('Choose the planner project folder first.')
  }
  return path.join(projectFolder, '.orca-planner', 'config.toml')
}

async function readConfigText(file: string): Promise<string> {
  try {
    return await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return ''
    }
    throw error
  }
}

export async function readOrcaTargetConfig(): Promise<TargetConfig> {
  const settings = await readPlannerSettings()
  if (!settings.projectFolder) {
    return {}
  }
  return parseOrcaTable(await readConfigText(await configFile()))
}

export function isValidTargetValue(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value !== '' &&
    !value.startsWith('-') &&
    ![...value].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f)
  )
}

export async function saveOrcaTargetConfig(v: Required<TargetConfig>): Promise<void> {
  if (!isValidTargetValue(v.repo) || !isValidTargetValue(v.model)) {
    throw new Error('repo and model must be non-empty single-line strings.')
  }
  const file = await configFile()
  const current = await readConfigText(file)
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, writeOrcaTable(current, v), 'utf8')
}
