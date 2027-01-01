import { useTranslate } from '@/i18n/use-translate'
import { toYaml, type Draft } from '../model/model'

/** Shown until a workflow is loaded, or why it could not be. */
export function EditorPlaceholder({
  loadError
}: {
  loadError: string | undefined
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      role="status"
      className="grid h-full place-items-center p-6 text-center text-xs text-muted-foreground"
    >
      {loadError ?? t('planner.workflows.loading', 'Loading…')}
    </div>
  )
}

/** The draft as the YAML it is saved as. */
export function DraftYaml({ draft }: { draft: Draft }): React.JSX.Element {
  return (
    <pre className="h-full overflow-auto scrollbar-sleek bg-editor-surface p-4 font-mono text-xs leading-relaxed">
      {toYaml(draft)}
    </pre>
  )
}
