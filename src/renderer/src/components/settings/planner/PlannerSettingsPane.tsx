import { useState } from 'react'
import { SettingsBadge, SettingsRow } from '../form-controls/SettingsFormControls'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { usePlannerInfo } from '@/lib/planner/use-planner-info'
import type { PlannerInfo } from '#shared/planner/planner-channels'
import type { CliError } from '#shared/planner/planner-types'
import { useStoreImport } from './store-import'
import { useStoreFolder } from './use-store-folder'
import { ImportStoreDialog } from './ImportStoreDialog'

export function PlannerSettingsPane(): React.JSX.Element {
  const { info, error, refetch } = usePlannerInfo()
  const { storeBusy, storeError, changeStore, resetStore } = useStoreFolder(refetch)
  const storeImport = useStoreImport(refetch)
  const [importOpen, setImportOpen] = useState(false)
  return (
    <>
      <PlannerStoreSettings
        info={info}
        busy={storeBusy}
        error={storeError ?? error}
        onChange={() => void changeStore()}
        onReset={() => void resetStore()}
        onImport={() => {
          storeImport.reset()
          setImportOpen(true)
        }}
      />
      <ImportStoreDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        state={storeImport.state}
        onChoose={() => void storeImport.choose()}
        onApply={(skipClashes) => void storeImport.apply(skipClashes)}
      />
    </>
  )
}

/** Where the plans are kept, why, and how to change it or bring in an old project folder. */
export function PlannerStoreSettings({
  info,
  busy,
  error,
  onChange,
  onReset,
  onImport
}: {
  /** Undefined until it has been read. */
  info: Pick<PlannerInfo, 'storePath' | 'storeOrigin' | 'available'> | undefined
  /** True while a change or reset is running. */
  busy: boolean
  error: CliError | undefined
  onChange: () => void
  onReset: () => void
  onImport: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const origin = info?.storeOrigin
  const locked = origin === undefined || origin === 'env'
  return (
    <SettingsGroup>
      <SettingsRow
        label={t('planner.settings.folder', 'Plan folder')}
        labelAccessory={
          origin === 'default' ? (
            <SettingsBadge tone="muted">
              {t('planner.store.origin.default', 'Default')}
            </SettingsBadge>
          ) : null
        }
        description={t(
          'planner.settings.folderDescription',
          'Every plan is kept here. Changing it moves and deletes nothing.'
        )}
        note={
          <div className="space-y-1 text-xs">
            <p className="font-mono break-all select-text">
              {info ? (info.storePath ?? '-') : t('planner.settings.loading', 'Reading…')}
            </p>
            {origin === 'env' ? (
              <p className="text-muted-foreground">
                {t(
                  'planner.store.envLocked',
                  'Set by the ORCA_PLANNER_STORE or ORCA_PLANNER_HOME environment variable, so it cannot be changed here.'
                )}
              </p>
            ) : null}
            <p role="status" className="text-destructive empty:hidden">
              {error?.message}
            </p>
          </div>
        }
        control={
          <div className="flex items-center gap-2">
            {origin === 'setting' ? (
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onReset}>
                {t('planner.store.reset', 'Reset to default')}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy || locked}
              onClick={onChange}
            >
              {t('planner.store.change', 'Change...')}
            </Button>
          </div>
        }
      />
      <SettingsRow
        label={t('planner.import.title', 'Import plans')}
        description={t(
          'planner.settings.importDescription',
          'Copy the plans of an older project folder into this one.'
        )}
        control={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy || info?.available !== true}
            onClick={onImport}
          >
            {t('planner.settings.import', 'Import...')}
          </Button>
        }
      />
    </SettingsGroup>
  )
}
