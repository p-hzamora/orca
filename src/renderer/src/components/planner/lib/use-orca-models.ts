import { useEffect, useState } from 'react'
import type { OrcaModels } from '../../../../../shared/planner/planner-channels'
import { listOrcaModels } from './orca'

/** The agents and models Orca can dispatch to, for the task's project when given; undefined while loading, no agents if it fails. */
export function useOrcaModels(project?: string): OrcaModels | undefined {
  const [models, setModels] = useState<OrcaModels | undefined>()
  useEffect(() => {
    let live = true
    listOrcaModels(project).then(
      (list) => live && setModels(list),
      () => live && setModels({ agents: [] })
    )
    return () => {
      live = false
    }
  }, [project])
  return models
}
