/** Images pasted into a task request, kept where the request's paths stay valid after the dialog closes. */
import { app } from 'electron'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

const MAX_BYTES = 10 * 1024 * 1024
const TYPES = [
  { ext: 'png', mime: 'image/png', magic: [0x89, 0x50, 0x4e, 0x47] },
  { ext: 'jpg', mime: 'image/jpeg', magic: [0xff, 0xd8, 0xff] },
  { ext: 'gif', mime: 'image/gif', magic: [0x47, 0x49, 0x46, 0x38] },
  { ext: 'webp', mime: 'image/webp', magic: [0x52, 0x49, 0x46, 0x46] }
]

const attachmentsDir = (): string => path.join(app.getPath('userData'), 'planner-attachments')

export async function savePlannerAttachment(bytes: unknown): Promise<string> {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength > MAX_BYTES) {
    throw new Error('The image must be at most 10 MB.')
  }
  const type = TYPES.find((t) => t.magic.every((byte, i) => bytes[i] === byte))
  if (!type) {
    throw new Error('Only PNG, JPEG, GIF and WebP images can be attached.')
  }
  const dir = attachmentsDir()
  await mkdir(dir, { recursive: true })
  const file = path.join(dir, `${randomUUID()}.${type.ext}`)
  await writeFile(file, bytes)
  return file
}

/** A data URL for a saved attachment; any other path reads as null, so requests cannot name files to show. */
export async function readPlannerAttachment(file: unknown): Promise<string | null> {
  if (typeof file !== 'string' || path.dirname(path.resolve(file)) !== attachmentsDir()) {
    return null
  }
  const type = TYPES.find((t) => file.endsWith(`.${t.ext}`))
  if (!type) {
    return null
  }
  try {
    if ((await stat(file)).size > MAX_BYTES) {
      return null
    }
    return `data:${type.mime};base64,${(await readFile(file)).toString('base64')}`
  } catch {
    return null
  }
}
