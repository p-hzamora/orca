/** The placeholder every tab shows until its feature plan fills it. */
export function PlannerPanelEmpty({
  title,
  body
}: {
  title: string
  body: string
}): React.JSX.Element {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-1 px-(--rail-page-gutter) py-10 text-center">
      <h2 className="text-sm font-semibold text-balance">{title}</h2>
      <p className="text-xs text-muted-foreground">{body}</p>
    </div>
  )
}
