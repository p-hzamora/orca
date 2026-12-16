/** A small heading for a section of a planner drawer or inspector. */
export function SectionTitle({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <h3 className="text-xs font-semibold text-muted-foreground">{children}</h3>
}
