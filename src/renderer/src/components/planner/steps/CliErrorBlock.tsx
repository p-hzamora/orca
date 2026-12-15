import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { CliError } from '../../../../../shared/planner/planner-types'

/** A failed read that replaces its content: code, message and what the CLI suggests next. */
export function CliErrorBlock({
  error,
  onRetry
}: {
  error: CliError
  onRetry: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-2 px-(--rail-page-gutter) py-4 text-xs"
    >
      <p className="font-medium text-destructive">{error.message}</p>
      <p className="font-mono text-muted-foreground">{error.code}</p>
      {error.next_steps?.map((step) => (
        <p key={step} className="text-muted-foreground">
          {step}
        </p>
      ))}
      <Button type="button" variant="outline" size="toolbar" onClick={onRetry}>
        {t('planner.retry', 'Retry')}
      </Button>
    </div>
  )
}
