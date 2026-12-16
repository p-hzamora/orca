import { useEffect, useState } from 'react'
import type { OrcaModels } from '../../../../../shared/planner/planner-channels'
import { listOrcaModels } from './orca'

/** The agents and models Orca can dispatch to; undefined while loading, no agents if it fails. */
export function useOrcaModels(): OrcaModels | undefined {
  const [models, setModels] = useState<OrcaModels | undefined>()
  useEffect(() => {
    let live = true
    listOrcaModels().then(
      (list) => live && setModels(list),
      () => live && setModels({ agents: [] })
    )
    return () => {
      live = false
    }
  }, [])
  return models
}
