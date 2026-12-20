import { useId } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { PlannerStoreOrigin } from '../../../../../shared/planner/planner-channels'
import type { CliError } from '../../../../../shared/planner/planner-types'

/** The parent folders truncate first so the last segment stays visible; the whole path stays in the DOM. */
function PathText({ path }: { path: string | null }): React.JSX.Element {
  if (path === null) {
    return <span>-</span>
  }
  const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1
  return (
    <>
      <span className="min-w-0 truncate">{path.slice(0, cut)}</span>
      <span className="shrink-0">{path.slice(cut)}</span>
    </>
  )
}

/** Where the plans are stored, why, and how to change it or bring in an old project store. */
export function StoreBar({
  storePath,
  storeOrigin,
  busy,
  onChange,
  onReset,
  onImport,
  error
}: {
  storePath: string | null
  storeOrigin: PlannerStoreOrigin
  /** True while a change or reset is running. */
  busy: boolean
  onChange: () => Promise<void>
  onReset: () => Promise<void>
  onImport: () => void
  /** Inline error from the last change, if any. */
  error: CliError | undefined
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const locked = storeOrigin === 'env'
  const origin = {
    env: t('planner.store.origin.env', 'Set by the environment'),
    setting: t('planner.store.origin.setting', 'Chosen in Orca'),
    default: t('planner.store.origin.default', 'Default')
  }[storeOrigin]
  return (
    <section
      aria-labelledby={`${ids}-title`}
      aria-busy={busy}
      className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-border px-(--rail-page-gutter) py-2 text-xs"
    >
      <h2 id={`${ids}-title`} className="sr-only">
        {t('planner.store.title', 'Plan store')}
      </h2>
      <dl className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-4 gap-y-0.5">
        <div className="flex min-w-0 items-baseline gap-1.5">
          <dt className="shrink-0 text-muted-foreground">
            {t('planner.store.location', 'Location')}
          </dt>
          <dd className="flex min-w-0 font-mono select-text">
            <PathText path={storePath} />
          </dd>
        </div>
        <div className="flex items-baseline gap-1.5">
          <dt className="shrink-0 text-muted-foreground">{t('planner.store.source', 'Source')}</dt>
          <dd>{origin}</dd>
        </div>
      </dl>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="toolbar"
          disabled={busy || locked}
          aria-describedby={locked ? `${ids}-locked` : undefined}
          onClick={() => void onChange()}
        >
          {t('planner.store.change', 'Change...')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="toolbar"
          disabled={busy || locked || storeOrigin === 'default'}
          aria-describedby={locked ? `${ids}-locked` : undefined}
          onClick={() => void onReset()}
        >
          {t('planner.store.reset', 'Reset to default')}
        </Button>
        <Button type="button" variant="ghost" size="toolbar" disabled={busy} onClick={onImport}>
          {t('planner.store.import', 'Import plans...')}
        </Button>
      </div>
      {locked ? (
        <p id={`${ids}-locked`} className="w-full text-muted-foreground">
          {t(
            'planner.store.envLocked',
            'Set by the ORCA_PLANNER_STORE or ORCA_PLANNER_HOME environment variable, so it cannot be changed here.'
          )}
        </p>
      ) : null}
      <p role="status" aria-live="polite" className="w-full text-destructive empty:hidden">
        {error
          ? `${t('planner.store.changeFailed', 'Could not change the plan store')}: ${error.message}`
          : ''}
      </p>
    </section>
  )
}
