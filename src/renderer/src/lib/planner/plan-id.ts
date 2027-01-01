// orca-planner's ID rule for tasks and plans.
export const PLANNER_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/

export function isPlanId(value: string): boolean {
  return PLANNER_ID_PATTERN.test(value)
}

/** A plan ID from free text: lower case, words joined by dashes, at most 64 characters. */
export function planIdFrom(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[^a-z0-9]+/, '')
    .slice(0, 64)
    .replace(/[-._]+$/, '')
}
