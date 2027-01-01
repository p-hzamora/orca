import { ScrollArea } from '@/components/ui/scroll-area'
import { useTranslate } from '@/i18n/use-translate'
import { useCli } from '../lib/use-cli'
import { BRIEF_HINT } from '../domain/brief'
import { CliErrorBlock } from './CliErrorBlock'

/** What a step running this step receives: `step brief`. */
export function StepBriefTab({ id, version }: { id: string; version: number }): React.JSX.Element {
  const t = useTranslate()
  const brief = useCli<{ content: string }>(['step-definition', 'brief', `${id}@${version}`])
  if (brief.error) {
    return <CliErrorBlock error={brief.error} onRetry={() => void brief.refetch()} />
  }
  return (
    <ScrollArea className="min-h-0 flex-1" aria-busy={brief.data === undefined}>
      <div className="flex flex-col gap-3 px-(--rail-page-gutter) py-3">
        <p className="text-xs text-muted-foreground">{BRIEF_HINT}</p>
        {brief.data === undefined ? (
          <div
            role="status"
            aria-label={t('planner.steps.briefLoading', 'Loading brief')}
            className="flex flex-col gap-2"
          >
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-3 animate-pulse rounded bg-muted/60" />
            ))}
          </div>
        ) : (
          <pre className="font-mono text-xs leading-relaxed whitespace-pre-wrap">
            {brief.data.content}
          </pre>
        )}
      </div>
    </ScrollArea>
  )
}
