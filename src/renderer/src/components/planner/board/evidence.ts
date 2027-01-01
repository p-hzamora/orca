/** Evidence of a completed step: flat names, each pointing at a file the CLI archives. Pure, no I/O. */
export type EvidenceInput = { readonly name: string; readonly path: string }

/** `--output NAME=PATH` for every named output. */
export function outputArgs(inputs: readonly EvidenceInput[]): string[] {
  return inputs.flatMap((e) => ['--output', `${e.name}=${e.path.trim()}`])
}

/** `--check N=NOTE` for every done-when criterion, numbered from 1. */
export function checkArgs(notes: readonly string[]): string[] {
  return notes.flatMap((note, i) => ['--check', `${i + 1}=${note.trim()}`])
}
