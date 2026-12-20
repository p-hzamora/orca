import { Suspense, useEffect, useState } from 'react'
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
import type { CliError } from '../../../../shared/planner/planner-types'
import { InstallEmptyState, type PlannerPathsDraft } from './InstallEmptyState'
import { useDevMode } from './lib/dev-mode'
import { hydrateSettingsCache } from './lib/settings-cache'
import { onPlannerLanding, takePlannerLanding } from './lib/planner-landing'
import { useStoreImport } from './lib/store-import'
import { toastOk } from './lib/toasts'
import { ImportStoreDialog } from './ui/ImportStoreDialog'
import { StoreBar } from './ui/StoreBar'
import { PLANNER_TABS, type PlannerTabId } from './planner-tabs'
import { usePlannerInfo } from './usePlannerInfo'
import { confirmDiscardPlannerChanges, guardPlannerLeave } from './lib/unsaved-changes'
import { DiscardChangesDialog } from './workflows/ui/DiscardChangesDialog'

function isTabId(value: string): value is PlannerTabId {
  return PLANNER_TABS.some((tab) => tab.id === value)
}

/** Null on success, else the failure text. */
async function writeStoreFolder(storeFolder: string | null): Promise<string | null> {
  try {
    await window.api.planner.settings.set({ storeFolder })
    return null
  } catch (failure) {
    return String(failure)
  }
}

export default function PlannerPage(): React.JSX.Element {
  const t = useTranslate()
  const { info, loading, error, refetch } = usePlannerInfo()
  const dev = useDevMode()
  const { tab } = useAppStoreKey('plannerLocation')
  const [activeTab, setActiveTab] = useState<PlannerTabId>(tab)
  // Back/Forward and landing requests move the store; unsaved changes are asked about first.
  useEffect(() => {
    if (tab !== activeTab) {
      guardPlannerLeave(() => setActiveTab(tab))
    }
  }, [tab, activeTab])
  useEffect(() => {
    const land = (next: string | null): void => {
      if (next && isTabId(next)) {
        guardPlannerLeave(() => appStoreActions.visitPlanner({ tab: next }))
      }
    }
    land(takePlannerLanding())
    return onPlannerLanding(() => land(takePlannerLanding()))
  }, [])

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
  const [storeBusy, setStoreBusy] = useState(false)
  const [storeError, setStoreError] = useState<CliError | undefined>(undefined)
  const [importOpen, setImportOpen] = useState(false)
  const [dismissed, setDismissed] = useState<string[] | undefined>(undefined)
  const [imported, setImported] = useState(false)
  const storePath = info?.storePath ?? null
  useEffect(() => {
    let live = true
    window.api.planner.settings
      .get()
      .then((settings) => live && setDismissed(settings.importDismissed))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [storePath])

  const saveStore = async (storeFolder: string | null): Promise<void> => {
    setStoreBusy(true)
    setStoreError(undefined)
    const failure = await writeStoreFolder(storeFolder)
    if (failure === null) {
      refetch()
      toastOk(t('planner.store.changed', 'Plan store changed'))
    } else {
      setStoreError({ code: 'bridge_error', message: failure })
    }
    setStoreBusy(false)
  }

  const changeStore = async (): Promise<void> => {
    if (!(await confirmDiscardPlannerChanges())) {
      return
    }
    try {
      const picked = await window.api.planner.pickFolder()
      if (picked !== null) {
        await saveStore(picked)
      }
    } catch (failure) {
      setStoreError({ code: 'bridge_error', message: String(failure) })
    }
  }

  const resetStore = async (): Promise<void> => {
    if (await confirmDiscardPlannerChanges()) {
      await saveStore(null)
    }
  }

  const dismissHint = (): void => {
    if (storePath === null) {
      return
    }
    const next = [...(dismissed ?? []), storePath]
    setDismissed(next)
    window.api.planner.settings.set({ importDismissed: next }).catch(() => undefined)
  }
  const showHint =
    ready &&
    dismissed !== undefined &&
    storePath !== null &&
    !imported &&
    !dismissed.includes(storePath)

  return (
    <RailPage as="main" aria-label={t('planner.title', 'Planner')}>
      <Tabs
        value={activeTab}
        onValueChange={(next) => {
          if (isTabId(next)) {
            guardPlannerLeave(() =>
              appStoreActions.visitPlanner({ tab: next, workflow: undefined })
            )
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
