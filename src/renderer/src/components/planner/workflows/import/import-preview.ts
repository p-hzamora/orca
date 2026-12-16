import type { ImageImportResult } from '../../../../../../shared/planner/planner-types'
import { MAX_IMAGE_BYTES } from '../../lib/planner-client'

export { MAX_IMAGE_BYTES }

export type PickedImage = { name: string; mime: string; base64: string; bytes: number }
export type ImageProblem = 'not-image' | 'too-large' | 'empty' | 'read-failed'
export type ImportedDraft = { id: string; mermaid: string; result: ImageImportResult }

/** The first image file on a paste or drop, or null. */
export function imageFromClipboard(data: DataTransfer): File | null {
  for (const file of data.files) {
    if (file.type.startsWith('image/')) {
      return file
    }
  }
  return null
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

/** Checks the type and size before reading the bytes. */
export async function readPicked(file: File): Promise<PickedImage | { problem: ImageProblem }> {
  if (!file.type.startsWith('image/')) {
    return { problem: 'not-image' }
  }
  if (file.size === 0) {
    return { problem: 'empty' }
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { problem: 'too-large' }
  }
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    return { name: file.name, mime: file.type, base64: toBase64(bytes), bytes: bytes.length }
  } catch {
    return { problem: 'read-failed' }
  }
}

/** A valid workflow ID from the file name, free among `taken`. */
export function draftIdFor(name: string, taken: ReadonlySet<string>): string {
  const stem = name
    .replace(/\.[^.]*$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const base = /^[a-z]/.test(stem) ? stem : `import-${stem}`.replace(/-+$/, '')
  const root = base === 'import' || base === '' ? 'import-image' : base
  let candidate = root
  for (let i = 2; taken.has(candidate); i++) {
    candidate = `${root}-${i}`
  }
  return candidate
}

/** A decision branch the reader left unlabelled shows its target as the label. */
export function withBranchLabels(result: ImageImportResult): ImageImportResult {
  const decisions = new Set(result.nodes.filter((n) => n.kind === 'decision').map((n) => n.key))
  return {
    ...result,
    edges: result.edges.map((e) =>
      decisions.has(e.source) && !e.label ? { ...e, label: e.target } : e
    )
  }
}
