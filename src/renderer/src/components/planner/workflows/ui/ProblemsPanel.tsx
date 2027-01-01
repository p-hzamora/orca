import { CircleX, X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type { Issue } from '../model/workflow-actions'

type ProblemsPanelProps = {
  issues: Issue[]
  onSelect: (node: string) => void
  onHide: () => void
}

/** The problems found in the draft, floating over the canvas; a node name selects that node. */
export function ProblemsPanel({ issues, onSelect, onHide }: ProblemsPanelProps): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      role="alert"
      aria-label={t('planner.workflows.problems', 'Problems')}
      className="absolute top-3 left-3 z-20 flex w-[min(28rem,calc(100%-1.5rem))] items-start gap-2 rounded-lg border border-floating-border bg-popover p-3 shadow-floating"
    >
      <CircleX aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
      <ul className="max-h-40 min-w-0 flex-1 space-y-1 overflow-auto scrollbar-sleek text-xs leading-snug">
        {issues.map((i, k) => (
          <li key={k}>
            {i.node ? (
              <button
                type="button"
                className="mr-1 font-mono text-destructive underline"
                onClick={() => i.node && onSelect(i.node)}
              >
                {i.node}
              </button>
            ) : null}
            {i.message}
          </li>
        ))}
      </ul>
      <button
        type="button"
        aria-label={t('planner.workflows.hideProblems', 'Hide problems')}
        onClick={onHide}
        className="text-muted-foreground hover:text-foreground"
      >
        <X className="size-4" />
      </button>
    </div>
  )
}
