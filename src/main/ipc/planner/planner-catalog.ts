/** The installed Claude Code skills and agents, for the Prompt's `/` and `@` suggestions. Read-only. */
import { readdir, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

import type { Catalog, CatalogItem, CatalogSource } from '../../../shared/planner/planner-types'

export type CatalogRoots = {
  /** ~/.claude, or CLAUDE_CONFIG_DIR. */
  claudeDir: string
  /** The project the planner runs in; its .claude folder is read. None reads only user and plugin ones. */
  projectDir: string | null
}

const FENCE = /^---[ \t]*$/

// Double-quoted values are read as JSON strings; YAML-only escapes (\e, \x41) fall back to the raw text.
function unquote(v: string): string {
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) {
    try {
      const parsed: string = JSON.parse(v)
      return parsed
    } catch {
      return v.slice(1, -1)
    }
  }
  if (v.length >= 2 && v.startsWith("'") && v.endsWith("'")) {
    return v.slice(1, -1).replaceAll("''", "'")
  }
  return v
}

/**
 * Name and description from a SKILL.md or agent file's YAML frontmatter. Supports `key: value`,
 * quoted values and `>` / `|` block scalars (joined into one line). No frontmatter gives the
 * fallback name and an empty description; an unclosed frontmatter gives null.
 */
export function parseFrontmatter(
  src: string,
  fallbackName: string
): { name: string; description: string } | null {
  const lines = src.replace(/^﻿/, '').split(/\r?\n/)
  if (!FENCE.test(lines[0] ?? '')) {
    return { name: fallbackName, description: '' }
  }
  const end = lines.findIndex((l, i) => i > 0 && FENCE.test(l))
  if (end === -1) {
    return null
  }
  const fields: Record<string, string> = {}
  for (let i = 1; i < end; i++) {
    const m = /^([A-Za-z_][\w-]*):(.*)$/.exec(lines[i])
    if (!m) {
      continue
    }
    const raw = m[2].trim()
    if (/^[>|][+-]?$/.test(raw)) {
      const block: string[] = []
      while (i + 1 < end && (/^\s/.test(lines[i + 1]) || lines[i + 1].trim() === '')) {
        block.push(lines[++i].trim())
      }
      fields[m[1]] = block.filter(Boolean).join(' ')
    } else {
      // A plain scalar may wrap onto indented continuation lines.
      const parts = [raw]
      while (i + 1 < end && /^\s+\S/.test(lines[i + 1])) {
        parts.push(lines[++i].trim())
      }
      fields[m[1]] = unquote(parts.join(' ')).replace(/\s+/g, ' ').trim()
    }
  }
  return { name: fields.name || fallbackName, description: fields.description ?? '' }
}

async function isKind(p: string, kind: 'file' | 'dir'): Promise<boolean> {
  try {
    const s = await stat(p)
    return kind === 'file' ? s.isFile() : s.isDirectory()
  } catch {
    return false
  }
}

async function list(dir: string): Promise<string[]> {
  try {
    return (await readdir(dir)).sort()
  } catch {
    return []
  }
}

async function readItem(
  file: string,
  fallback: string
): Promise<{ name: string; description: string } | null> {
  try {
    return parseFrontmatter(await readFile(file, 'utf8'), fallback)
  } catch {
    return null
  }
}

type Found = { name: string; description: string; path: string }

async function skillsIn(dir: string): Promise<Found[]> {
  const out: Found[] = []
  for (const entry of await list(dir)) {
    const file = path.join(dir, entry, 'SKILL.md')
    if (!(await isKind(path.join(dir, entry), 'dir')) || !(await isKind(file, 'file'))) {
      continue
    }
    const item = await readItem(file, entry)
    if (item) {
      out.push({ ...item, path: file })
    }
  }
  return out
}

async function agentsIn(dir: string): Promise<Found[]> {
  const out: Found[] = []
  for (const entry of await list(dir)) {
    const file = path.join(dir, entry)
    if (!entry.endsWith('.md') || !(await isKind(file, 'file'))) {
      continue
    }
    const item = await readItem(file, entry.slice(0, -3))
    if (item) {
      out.push({ ...item, path: file })
    }
  }
  return out
}

async function plugins(claudeDir: string): Promise<{ plugin: string; installPath: string }[]> {
  try {
    const json: {
      plugins?: Record<string, { installPath?: unknown } | { installPath?: unknown }[]>
    } = JSON.parse(
      await readFile(path.join(claudeDir, 'plugins', 'installed_plugins.json'), 'utf8')
    )
    const out: { plugin: string; installPath: string }[] = []
    for (const [key, value] of Object.entries(json.plugins ?? {})) {
      const plugin = key.split('@')[0]
      for (const install of Array.isArray(value) ? value : [value]) {
        if (install && typeof install.installPath === 'string') {
          out.push({ plugin, installPath: install.installPath })
        }
      }
    }
    return out
  } catch {
    return []
  }
}

/** Every skill and agent under the project, user and plugin folders. Never throws. */
export async function scanCatalog(roots: CatalogRoots): Promise<Catalog> {
  const skills: CatalogItem[] = []
  const agents: CatalogItem[] = []
  const add = (to: CatalogItem[], found: Found[], source: CatalogSource, plugin?: string) => {
    for (const f of found) {
      const name = plugin ? `${plugin}:${f.name}` : f.name
      if (to.some((i) => i.name === name)) {
        continue
      }
      to.push(
        plugin
          ? { name, description: f.description, source, plugin, path: f.path }
          : { name, description: f.description, source, path: f.path }
      )
    }
  }
  if (roots.projectDir) {
    const project = path.join(roots.projectDir, '.claude')
    add(skills, await skillsIn(path.join(project, 'skills')), 'project')
    add(agents, await agentsIn(path.join(project, 'agents')), 'project')
  }
  add(skills, await skillsIn(path.join(roots.claudeDir, 'skills')), 'user')
  add(agents, await agentsIn(path.join(roots.claudeDir, 'agents')), 'user')
  for (const p of await plugins(roots.claudeDir)) {
    add(skills, await skillsIn(path.join(p.installPath, 'skills')), 'plugin', p.plugin)
    add(agents, await agentsIn(path.join(p.installPath, 'agents')), 'plugin', p.plugin)
  }
  const byName = (a: CatalogItem, b: CatalogItem) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  return { skills: skills.sort(byName), agents: agents.sort(byName) }
}

export function defaultRoots(env: NodeJS.ProcessEnv, projectDir: string | null): CatalogRoots {
  return { claudeDir: env.CLAUDE_CONFIG_DIR || path.join(homedir(), '.claude'), projectDir }
}

/** scanCatalog, remembered for `ttlMs`; concurrent calls share one scan. */
export function cachedCatalog(roots: CatalogRoots, ttlMs = 30_000): () => Promise<Catalog> {
  let at = 0
  let current: Promise<Catalog> | null = null
  return () => {
    if (!current || Date.now() - at > ttlMs) {
      at = Date.now()
      current = scanCatalog(roots)
    }
    return current
  }
}

const catalogCache = new Map<string, () => Promise<Catalog>>()

/** The catalog for one project folder (or none: user and plugin items only), cached for 30 s. */
export function readCatalog(projectFolder: string | null): Promise<Catalog> {
  const key = projectFolder ?? ''
  let read = catalogCache.get(key)
  if (!read) {
    read = cachedCatalog(defaultRoots(process.env, projectFolder))
    catalogCache.set(key, read)
  }
  return read().catch(() => ({ skills: [], agents: [] }))
}
