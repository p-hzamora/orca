import { Suspense, useEffect, useState } from 'react'
import { Terminal } from 'lucide-react'
import { RailPage } from '@/components/rail-page/RailPage'
import { RailPageHeader } from '@/components/rail-page/RailPageHeader'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { registerWindowCloseGuard } from '@/app-shell/shutdown/window-close-request-coordinator'
import { DevLog } from './DevLog'
import { InstallEmptyState, type PlannerPathsDraft } from './InstallEmptyState'
import { useDevMode } from './lib/dev-mode'
import { hydrateSettingsCache } from './lib/settings-cache'
import { onPlannerLanding, takePlannerLanding } from './lib/planner-landing'
import { PLANNER_TABS, type PlannerTabId } from './planner-tabs'
import { usePlannerInfo } from './usePlannerInfo'
import { confirmDiscardPlannerChanges, guardPlannerLeave } from './lib/unsaved-changes'
import { DiscardChangesDialog } from './workflows/ui/DiscardChangesDialog'

function isTabId(value: string): value is PlannerTabId {
  return PLANNER_TABS.some((tab) => tab.id === value)
}

export default function PlannerPage(): React.JSX.Element {
  const t = useTranslate()
  const { info, loading, error, refetch } = usePlannerInfo()
  const dev = useDevMode()
  const [activeTab, setActiveTab] = useState<PlannerTabId>(() => {
    const landing = takePlannerLanding()
    return landing && isTabId(landing) ? landing : 'workflows'
  })
  // A landing request while the page is open still asks before dropping unsaved changes.
  useEffect(
    () =>
      onPlannerLanding((tab) => {
        takePlannerLanding()
        if (isTabId(tab)) {
          guardPlannerLeave(() => setActiveTab(tab))
        }
      }),
    []
  )

  useEffect(() => {
    void hydrateSettingsCache()
  }, [])
  useEffect(() => registerWindowCloseGuard(confirmDiscardPlannerChanges), [])

  const savePaths = async (draft: PlannerPathsDraft): Promise<void> => {
    await window.api.planner.settings.set({
      cliPath: draft.cliPath,
      projectFolder: draft.projectFolder.trim() === '' ? null : draft.projectFolder
    })
    refetch()
  }

  const ready = info?.available === true
  return (
    <RailPage as="main" aria-label={t('planner.title', 'Planner')}>
      <RailPageHeader
        title={t('planner.title', 'Planner')}
        close={{
          label: t('planner.close', 'Close planner'),
          tooltip: t('planner.closeTooltip', 'Close · Esc'),
          onClose: () => guardPlannerLeave(appStoreActions.closePlannerPage)
        }}
        meta={
          ready
            ? t('planner.cliVersion', 'orca-planner {{value0}}', { value0: info.version ?? '' })
            : undefined
        }
        metaTitle={info?.storePath ?? undefined}
        actions={
          <Button
            type="button"
            variant={dev.on ? 'secondary' : 'ghost'}
            size="toolbar"
            aria-pressed={dev.on}
            onClick={dev.toggle}
          >
            <Terminal className="size-3.5" aria-hidden />
            {t('planner.devLog.toggle', 'Developer log')}
          </Button>
        }
      />
      {loading && info === undefined ? (
        <div
          role="status"
          aria-label={t('planner.loading', 'Loading planner')}
          className="flex flex-col gap-2 px-(--rail-page-gutter) py-4"
        >
          <div className="h-4 w-48 animate-pulse rounded bg-muted/70" />
          <div className="h-3 w-80 animate-pulse rounded bg-muted/50" />
          <p className="text-xs text-muted-foreground">
            {t(
              'planner.preparing',
              'Preparing the planner engine. The first start can take a few minutes.'
            )}
          </p>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-2 px-(--rail-page-gutter) py-4 text-xs"
        >
          <p>{error.message}</p>
          <Button type="button" variant="outline" size="toolbar" onClick={refetch}>
            {t('planner.retry', 'Retry')}
          </Button>
        </div>
      ) : info && !ready ? (
        <InstallEmptyState
          key={`${info.cliPath}|${info.projectFolder ?? ''}`}
          reason={info.reason === 'failed' ? 'failed' : 'missing'}
          guidance={info.guidance}
          cliPath={info.cliPath}
          projectFolder={info.projectFolder}
          onRetry={refetch}
          onSave={savePaths}
        />
      ) : (
        <>
          {info ? (
            <p className="truncate px-(--rail-page-gutter) py-1.5 text-xs text-muted-foreground">
              {t('planner.statusLine', 'orca-planner {{value0}} · Store: {{value1}}', {
                value0: info.version ?? '',
                value1: info.storePath ?? '—'
              })}
            </p>
          ) : null}
          <Tabs
            value={activeTab}
            onValueChange={(next) => {
              if (isTabId(next)) {
                guardPlannerLeave(() => setActiveTab(next))
              }
            }}
            className="min-h-0 flex-1"
          >
            <div className="h-9 shrink-0 border-b border-border px-(--rail-page-gutter)">
              <TabsList
                variant="line"
                size="header"
                aria-label={t('planner.tabs.label', 'Planner sections')}
              >
                {PLANNER_TABS.map((tab) => (
                  <TabsTrigger key={tab.id} value={tab.id}>
                    {t(tab.labelKey, tab.labelDefault)}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            {PLANNER_TABS.map(({ id, Panel }) => (
              <TabsContent key={id} value={id} className="flex min-h-0 flex-col">
                <Suspense fallback={null}>
                  <Panel />
                </Suspense>
              </TabsContent>
            ))}
          </Tabs>
        </>
      )}
      {dev.on ? <DevLog /> : null}
      <DiscardChangesDialog />
    </RailPage>
  )
}
