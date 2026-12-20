/** Last segment of an absolute posix or win32 path; the path itself when it has none. */
export function projectLabel(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, '')
  const last = trimmed.split(/[\\/]/).at(-1)
  return last === undefined || last === '' ? path : last
}
