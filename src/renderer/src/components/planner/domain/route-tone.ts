/** How a branch label reads: a yes-like label passes, a no-like label fails. */
export function tone(label: string | null): 'yes' | 'no' | 'plain' {
  if (!label) {
    return 'plain'
  }
  const l = label.toLowerCase()
  if (/^(yes|y|pass(ed)?|ok|approved?|true|success|done|green|accept(ed)?)$/.test(l)) {
    return 'yes'
  }
  if (/^(no|n|fail(ed)?|ko|reject(ed)?|false|error|red|retry|fix)$/.test(l)) {
    return 'no'
  }
  return 'plain'
}
