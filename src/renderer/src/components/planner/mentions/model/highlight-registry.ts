// The named highlights every mention field shares; `::highlight(planner-mention…)` in mention-highlights.css styles them.
type Registry = { known: Highlight; unknown: Highlight; hover: Highlight }
let registry: Registry | null | undefined

/** The shared named highlights; every field adds and removes only its own ranges. */
export function highlights(): Registry | null {
  if (registry === undefined) {
    registry =
      typeof Highlight === 'function' && 'highlights' in CSS
        ? { known: new Highlight(), unknown: new Highlight(), hover: new Highlight() }
        : null
    if (registry) {
      CSS.highlights.set('planner-mention', registry.known)
      CSS.highlights.set('planner-mention-unknown', registry.unknown)
      CSS.highlights.set('planner-mention-hover', registry.hover)
    }
  }
  return registry
}
