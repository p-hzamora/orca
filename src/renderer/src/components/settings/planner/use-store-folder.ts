import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import type { CliError } from '#shared/planner/planner-types'

/** Null on success, else the failure text. */
async function writeStoreFolder(storeFolder: string | null): Promise<string | null> {
  try {
    await window.api.planner.settings.set({ storeFolder })
    return null
  } catch (failure) {
    return String(failure)
  }
}

/** Changes the folder plans are kept in. The Planner page, which asks about unsaved changes, is closed by now. */
export function useStoreFolder(refetch: () => void): {
  storeBusy: boolean
  storeError: CliError | undefined
  changeStore: () => Promise<void>
  resetStore: () => Promise<void>
} {
  const t = useTranslate()
  const [storeBusy, setStoreBusy] = useState(false)
  const [storeError, setStoreError] = useState<CliError | undefined>(undefined)
  const saveStore = async (storeFolder: string | null): Promise<void> => {
    setStoreBusy(true)
    setStoreError(undefined)
    const failure = await writeStoreFolder(storeFolder)
    if (failure === null) {
      refetch()
      toast.success(t('planner.store.changed', 'Plan folder changed'))
    } else {
      setStoreError({ code: 'bridge_error', message: failure })
    }
    setStoreBusy(false)
  }

  const changeStore = async (): Promise<void> => {
    try {
      const picked = await window.api.planner.pickFolder()
      if (picked !== null) {
        await saveStore(picked)
      }
    } catch (failure) {
      setStoreError({ code: 'bridge_error', message: String(failure) })
    }
  }

  const resetStore = (): Promise<void> => saveStore(null)

  return { storeBusy, storeError, changeStore, resetStore }
}
