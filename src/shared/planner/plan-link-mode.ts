/** Links of an orca-planner plan file and the one edit the GUI makes to it: a link's `mode`. */
import { isMap, isNode, isScalar, isSeq, parseDocument } from 'yaml'
import type { Document, YAMLMap } from 'yaml'

export type LinkMode = 'after-output' | 'after-task'

/** Default first: a link without `mode` is `after-output`. */
export const LINK_MODES: readonly LinkMode[] = ['after-output', 'after-task']

export type PlanLink = {
  readonly fromTask: string
  readonly toTask: string
  readonly outputs: readonly string[]
  readonly mode: LinkMode
  readonly metadata: Readonly<Record<string, unknown>>
}

export type SetLinkModeRequest = {
  /** Absolute path inside the project folder. */
  readonly planFile: string
  readonly from: string
  readonly to: string
  readonly mode: LinkMode
}

export type SetLinkModeError =
  | 'plan_sealed'
  | 'outside_project'
  | 'link_not_found'
  | 'invalid_file'
  | 'unreadable'
  | 'write_failed'

export type SetLinkModeReply =
  | { readonly ok: true; readonly changed: boolean }
  | { readonly ok: false; readonly error: SetLinkModeError; readonly message: string }

export type ReadPlanFileReply =
  | {
      readonly ok: true
      readonly planId: string
      readonly taskIds: readonly string[]
      readonly links: readonly PlanLink[]
      readonly sealed: boolean
    }
  | { readonly ok: false; readonly error: SetLinkModeError; readonly message: string }

export type ReadLinksResult =
  | {
      readonly ok: true
      readonly planId: string
      readonly taskIds: string[]
      readonly links: PlanLink[]
    }
  | { readonly ok: false; readonly error: 'invalid_file' }

export type SetLinkModeInTextResult =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly error: 'link_not_found' | 'invalid_file' | 'write_failed' }

export function isLinkMode(value: unknown): value is LinkMode {
  return value === 'after-output' || value === 'after-task'
}

function parsePlanDocument(text: string): Document.Parsed | null {
  const doc = parseDocument(text)
  if (doc.errors.length > 0 || !isMap(doc.contents)) {
    return null
  }
  if (doc.has('diagram') || !isSeq(doc.get('links', true))) {
    return null
  }
  return doc
}

function asStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
}

/** Reads the plan's id, task ids and `links:` entries without evaluating the file. */
export function readLinksFromText(text: string): ReadLinksResult {
  const doc = parsePlanDocument(text)
  if (doc === null) {
    return { ok: false, error: 'invalid_file' }
  }
  const json: unknown = doc.toJS()
  if (typeof json !== 'object' || json === null) {
    return { ok: false, error: 'invalid_file' }
  }
  const root = new Map(Object.entries(json))
  const id = root.get('id')
  const tasks = root.get('tasks')
  const rawLinks = root.get('links')
  if (typeof id !== 'string' || !Array.isArray(rawLinks)) {
    return { ok: false, error: 'invalid_file' }
  }
  const taskIds =
    typeof tasks === 'object' && tasks !== null && !Array.isArray(tasks) ? Object.keys(tasks) : []
  const links: PlanLink[] = []
  for (const raw of rawLinks) {
    if (typeof raw !== 'object' || raw === null) {
      return { ok: false, error: 'invalid_file' }
    }
    const entry = new Map(Object.entries(raw))
    const from = entry.get('from')
    const to = entry.get('to')
    if (typeof from !== 'string' || typeof to !== 'string') {
      return { ok: false, error: 'invalid_file' }
    }
    const mode = entry.get('mode')
    const metadata = entry.get('metadata')
    links.push({
      fromTask: from,
      toTask: to,
      outputs: asStringList(entry.get('outputs')),
      mode: isLinkMode(mode) ? mode : 'after-output',
      metadata:
        typeof metadata === 'object' && metadata !== null && !Array.isArray(metadata)
          ? Object.fromEntries(Object.entries(metadata))
          : {}
    })
  }
  return { ok: true, planId: id, taskIds, links }
}

/** Sets one link's `mode`; the result differs from `text` only in that scalar. */
export function setLinkModeInText(
  text: string,
  from: string,
  to: string,
  mode: LinkMode
): SetLinkModeInTextResult {
  const doc = parsePlanDocument(text)
  const links = doc?.get('links', true)
  if (doc === null || !isSeq(links)) {
    return { ok: false, error: 'invalid_file' }
  }
  const item = links.items.find(
    (entry) => isMap(entry) && entry.get('from') === from && entry.get('to') === to
  )
  if (!isMap(item)) {
    return { ok: false, error: 'link_not_found' }
  }
  const current = item.get('mode', true)
  if (isScalar(current) && current.range) {
    if (current.value === mode) {
      return { ok: true, text }
    }
    const [start, end] = current.range
    const written =
      current.type === 'QUOTE_DOUBLE'
        ? `"${mode}"`
        : current.type === 'QUOTE_SINGLE'
          ? `'${mode}'`
          : mode
    // Splicing the scalar keeps comments, quoting and key order of everything else.
    return {
      ok: true,
      text: text.slice(0, start) + written + text.slice(trimEnd(text, start, end))
    }
  }
  if (current === undefined && mode === 'after-output') {
    return { ok: true, text }
  }
  const inserted = insertModeKey(text, item, mode)
  if (inserted !== null) {
    return { ok: true, text: inserted }
  }
  item.set('mode', mode)
  // A key that was absent can only be added by re-serialising; refuse when that reflows the file.
  const unchangedElsewhere = String(parseDocument(text)) === text
  return unchangedElsewhere ? { ok: true, text: String(doc) } : { ok: false, error: 'write_failed' }
}

/** Adds an absent `mode` key as plain text after the entry's last pair, so aligned files keep their layout. */
function insertModeKey(text: string, item: YAMLMap, mode: LinkMode): string | null {
  const start = item.range?.[0]
  const lastValue = item.items.at(-1)?.value
  const valueRange = isNode(lastValue) ? lastValue.range : null
  if (start === undefined || !valueRange) {
    return null
  }
  const at = trimEnd(text, start, valueRange[1])
  if (item.flow) {
    return text.slice(at).trimStart().startsWith('}')
      ? `${text.slice(0, at)}, mode: ${mode}${text.slice(at)}`
      : null
  }
  const column = start - (text.lastIndexOf('\n', start - 1) + 1)
  return `${text.slice(0, at)}\n${' '.repeat(column)}mode: ${mode}${text.slice(at)}`
}

/** End of the value proper: the scalar range may include trailing spaces. */
function trimEnd(text: string, start: number, end: number): number {
  let cut = end
  while (cut > start && /\s/.test(text.charAt(cut - 1))) {
    cut -= 1
  }
  return cut
}
