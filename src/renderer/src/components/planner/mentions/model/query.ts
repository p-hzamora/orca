import type { CatalogItem } from '../../../../../../shared/planner/planner-types'

export type MentionKind = 'skill' | 'agent'

export const TRIGGERS: Record<MentionKind, '/' | '@'> = { skill: '/', agent: '@' }

/** A mention being typed: the trigger character at `start`, then `query` up to the caret. */
export type Trigger = {
  kind: MentionKind
  start: number
  query: string
}

const isSpace = (c: string) => /\s/.test(c)

/**
 * The mention being typed at `caret`, or null. The token runs back from the caret to the first
 * whitespace (or the start of the text) and must begin with `/` (skill) or `@` (agent).
 */
export function findTrigger(text: string, caret: number): Trigger | null {
  if (caret < 1 || caret > text.length) {
    return null
  }
  let start = caret
  while (start > 0 && !isSpace(text[start - 1])) {
    start--
  }
  if (start === caret) {
    return null
  }
  const first = text[start]
  const kind: MentionKind | null = first === '/' ? 'skill' : first === '@' ? 'agent' : null
  return kind ? { kind, start, query: text.slice(start + 1, caret) } : null
}

/**
 * The catalogue item a mention names. A plugin item also answers to its bare name (`/python-syntax` for
 * `python-suite:python-syntax`), as Claude Code resolves it, when only one plugin has that name.
 */
export function findCatalogItem(
  items: readonly CatalogItem[],
  name: string
): CatalogItem | undefined {
  const exact = items.find((item) => item.name === name)
  if (exact || name.includes(':')) {
    return exact
  }
  const bare = items.filter((item) => item.name.slice(item.name.indexOf(':') + 1) === name)
  return bare.length === 1 ? bare[0] : undefined
}

const byName = (a: CatalogItem, b: CatalogItem) => {
  const x = a.name.toLowerCase()
  const y = b.name.toLowerCase()
  return x < y ? -1 : x > y ? 1 : 0
}

function tier(item: CatalogItem, q: string): number {
  const name = item.name.toLowerCase()
  const local = name.includes(':') ? name.slice(name.indexOf(':') + 1) : name
  if (name.startsWith(q) || local.startsWith(q)) {
    return 0
  }
  if (name.includes(q)) {
    return 1
  }
  if (item.description.toLowerCase().includes(q)) {
    return 2
  }
  return -1
}

/**
 * Items matching `query`, best first: name prefix (or prefix after `plugin:`), then name
 * substring, then description. Case-insensitive; alphabetical within a tier.
 */
export function rankItems(items: readonly CatalogItem[], query: string): CatalogItem[] {
  const q = query.toLowerCase()
  return items
    .map((item) => ({ item, tier: tier(item, q) }))
    .filter((r) => r.tier >= 0)
    .sort((a, b) => a.tier - b.tier || byName(a.item, b.item))
    .map((r) => r.item)
}

/**
 * Replace the trigger and its query with `/name` or `@name` and a space (a following whitespace
 * character is reused), and return the caret just after that space.
 */
export function applyMention(
  text: string,
  trigger: Trigger,
  item: CatalogItem
): { text: string; caret: number } {
  const end = trigger.start + 1 + trigger.query.length
  const mention = TRIGGERS[trigger.kind] + item.name
  const rest = text.slice(end)
  const reuse = rest.length > 0 && isSpace(rest[0])
  const next = text.slice(0, trigger.start) + mention + (reuse ? '' : ' ') + rest
  return { text: next, caret: trigger.start + mention.length + 1 }
}

const NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]*(?::[A-Za-z0-9][A-Za-z0-9_.-]*)?$/
const TRAILING = /[.,;:!?)\]'"`]+$/

/** A mention's place in a text: `start` is the trigger character, `end` follows the name. */
export type MentionSpan = { kind: MentionKind; name: string; start: number; end: number }

/**
 * Every skill (`/name`) and agent (`@name`) mention, in order. A mention starts the text or follows
 * whitespace, like the ones `findTrigger` offers; trailing punctuation is not part of the name, and a
 * token such as `/tmp/x` or `@types/node` is not a mention.
 */
export function mentionSpans(text: string): MentionSpan[] {
  const spans: MentionSpan[] = []
  for (const match of text.matchAll(/\S+/g)) {
    const token = match[0]
    const kind: MentionKind | null = token[0] === '/' ? 'skill' : token[0] === '@' ? 'agent' : null
    const name = token.slice(1).replace(TRAILING, '')
    if (kind && NAME.test(name)) {
      spans.push({ kind, name, start: match.index, end: match.index + 1 + name.length })
    }
  }
  return spans
}

/** The skills and agents a text mentions, in order of first use, without repeats. */
export function extractMentions(text: string): { skills: string[]; agents: string[] } {
  const found: { skills: string[]; agents: string[] } = { skills: [], agents: [] }
  for (const span of mentionSpans(text)) {
    const list = span.kind === 'skill' ? found.skills : found.agents
    if (!list.includes(span.name)) {
      list.push(span.name)
    }
  }
  return found
}
