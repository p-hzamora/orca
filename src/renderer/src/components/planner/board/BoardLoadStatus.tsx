import { useTranslate } from '@/i18n/use-translate'
import type { CliError } from '#shared/planner/planner-types'

/** Why the board could not load, or a skeleton while it loads the first time. */
export function BoardLoadStatus({
  error,
  loading
}: {
  error: CliError | undefined
  loading: boolean
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-0.5 px-(--rail-page-gutter) py-3 text-xs text-destructive"
        >
          <p>{error.message}</p>
          {(error.next_steps ?? []).map((step) => (
            <p key={step} className="text-muted-foreground">
              {step}
            </p>
          ))}
        </div>
      ) : null}
      {loading ? (
        <div role="status" className="flex flex-col gap-2 px-(--rail-page-gutter) py-4">
          <div className="h-4 w-48 animate-pulse rounded bg-muted/70" />
          <div className="h-3 w-80 animate-pulse rounded bg-muted/50" />
          <span className="sr-only">{t('planner.board.loading', 'Loading tasks')}</span>
        </div>
      ) : null}
    </>
  )
}
