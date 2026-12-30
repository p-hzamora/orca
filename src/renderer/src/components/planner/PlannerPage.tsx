import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Terminal } from 'lucide-react'
import { RailPage } from '@/components/rail-page/RailPage'
import { RailPageHeader } from '@/components/rail-page/RailPageHeader'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { registerWindowCloseGuard } from '@/app-shell/shutdown/window-close-request-coordinator'
import { DevLog } from './DevLog'
import { InstallEmptyState, type PlannerPathsDraft } from './InstallEmptyState'
import { useDevMode } from './lib/dev-mode'
import { hydrateSettingsCache } from './lib/settings-cache'
import { onPlannerLanding, takePlannerLanding } from './lib/planner-landing'
import { useStoreImport } from './lib/store-import'
import { useImportHint } from './lib/use-import-hint'
import { useStoreFolder } from './lib/use-store-folder'
import { ImportStoreDialog } from './ui/ImportStoreDialog'
import { StoreBar } from './ui/StoreBar'
import { PLANNER_TABS, type PlannerTabId } from './planner-tabs'
import { usePlannerInfo } from './usePlannerInfo'
import { confirmDiscardPlannerChanges, guardPlannerLeave } from './lib/unsaved-changes'
import { DiscardChangesDialog } from './workflows/ui/DiscardChangesDialog'

function isTabId(value: string): value is PlannerTabId {
  return PLANNER_TABS.some((tab) => tab.id === value)
}

/** The tab shown. Any move to another one asks about unsaved changes, once. */
function useActiveTab(): {
  activeTab: PlannerTabId
  visitTab: (tab: PlannerTabId) => void
} {
  const location = useAppStoreKey('plannerLocation')
  const [activeTab, setActiveTab] = useState<PlannerTabId>(location.tab)
  // The last location the user agreed to; another tab in the store came from Back or Forward.
  const agreed = useRef(location)
  useEffect(() => {
    const before = agreed.current
    agreed.current = location
    if (location.tab === before.tab) {
      setActiveTab(location.tab)
      return
    }
    void confirmDiscardPlannerChanges().then((leave) => {
      if (leave) {
        setActiveTab(location.tab)
      } else {
        agreed.current = before
        appStoreActions.visitPlanner({ workflow: undefined, taskId: undefined, ...before })
      }
    })
  }, [location])

  const visitTab = useCallback((tab: PlannerTabId): void => {
    guardPlannerLeave(() => {
      agreed.current = { ...agreed.current, tab }
      appStoreActions.visitPlanner({ tab, workflow: undefined })
    })
  }, [])
  useEffect(() => {
    const land = (next: string | null): void => {
      if (next && isTabId(next)) {
        visitTab(next)
      }
    }
    land(takePlannerLanding())
    return onPlannerLanding(() => land(takePlannerLanding()))
  }, [visitTab])
  return { activeTab, visitTab }
}

export default function PlannerPage(): React.JSX.Element {
  const t = useTranslate()
  const { info, loading, error, refetch } = usePlannerInfo()
  const dev = useDevMode()
  const { activeTab, visitTab } = useActiveTab()

  useEffect(() => {
    void hydrateSettingsCache()
  }, [])
  useEffect(() => registerWindowCloseGuard(confirmDiscardPlannerChanges), [])

  const ready = info?.available === true
  const savePaths = async (draft: PlannerPathsDraft): Promise<void> => {
    await window.api.planner.settings.set({ cliPath: draft.cliPath })
    refetch()
  }

  const storeImport = useStoreImport(refetch)
  const { storeBusy, storeError, changeStore, resetStore } = useStoreFolder(refetch)
  const [importOpen, setImportOpen] = useState(false)
  const storePath = info?.storePath ?? null
  const { showHint, dismissHint, setImported } = useImportHint(storePath, ready)
  return (
    <RailPage as="main" aria-label={t('planner.title', 'Planner')}>
      <Tabs
        value={activeTab}
        onValueChange={(next) => {
          if (isTabId(next)) {
            visitTab(next)
          }
        }}
        className="min-h-0 flex-1"
      >
        <RailPageHeader
          title={t('planner.title', 'Planner')}
          close={{
            label: t('planner.close', 'Close planner'),
            tooltip: t('planner.closeTooltip', 'Close · Esc'),
            onClose: () => guardPlannerLeave(appStoreActions.closePlannerPage)
          }}
          scope={
            ready ? (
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
            ) : undefined
          }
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
            key={info.cliPath}
            reason={info.reason === 'failed' ? 'failed' : 'missing'}
            guidance={info.guidance}
            cliPath={info.cliPath}
            onRetry={refetch}
            onSave={savePaths}
          />
        ) : (
          <>
            <StoreBar
              storePath={storePath}
              storeOrigin={info?.storeOrigin ?? 'default'}
              busy={storeBusy}
              onChange={changeStore}
              onReset={resetStore}
              onImport={() => {
                storeImport.reset()
                setImportOpen(true)
              }}
              error={storeError}
            />
            {showHint ? (
              <aside className="flex items-center gap-2 border-b border-border px-(--rail-page-gutter) py-1.5 text-xs text-muted-foreground">
                <p className="min-w-0 flex-1">
                  {t('planner.store.hint', 'Plans from an older project folder can be imported.')}
                </p>
                <Button type="button" variant="ghost" size="toolbar" onClick={dismissHint}>
                  {t('planner.store.hintDismiss', 'Dismiss import hint')}
                </Button>
              </aside>
            ) : null}
            {PLANNER_TABS.map(({ id, Panel }) => (
              <TabsContent key={id} value={id} className="flex min-h-0 flex-col">
                <Suspense fallback={null}>
                  <Panel key={storePath ?? ''} />
                </Suspense>
              </TabsContent>
            ))}
          </>
        )}
      </Tabs>
      <ImportStoreDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        state={storeImport.state}
        onChoose={() => void storeImport.choose()}
        onApply={(skipClashes) => {
          setImported(true)
          void storeImport.apply(skipClashes)
        }}
      />
      {dev.on ? <DevLog /> : null}
      <DiscardChangesDialog />
    </RailPage>
  )
}
