import React, { useState } from 'react'
import { AgentLaunchPicker } from '@/components/agent/AgentLaunchPicker'
import { useAgentMenuObservation } from '@/components/agent/launch-menu/use-new-tab-agent-menu-rows'
import { useTranslate } from '@/i18n/use-translate'
import { isTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-config'
import type { AgentPickerDraft } from '../../../../../shared/agent-launch/picker/agent-launch-picker'

export type WorkerChoice = { worker: string | null; model: string | null; effort: string | null }

// Planner workers run on this computer, in a git worktree the coordinator dispatches to.
const TARGET = { workspace: { kind: 'git-worktree' as const } }
const DETECTION = { kind: 'local' as const }

/** The draft the picker opens on: the worker's agent with its saved model and effort. */
function draftOf(choice: WorkerChoice): AgentPickerDraft | undefined {
  if (!isTuiAgent(choice.worker)) {
    return undefined
  }
  return {
    agent: choice.worker,
    surface: 'terminal',
    choices: {
      ...(choice.model ? { model: choice.model } : {}),
      options: choice.effort ? { effort: choice.effort } : {}
    }
  }
}

/** Orca's agent picker (Create worktree's): one field for a worker's agent, model and effort. */
export function WorkerPicker({
  value,
  emptyLabel,
  required = false,
  onChange
}: {
  value: WorkerChoice
  emptyLabel?: string
  /** A model must stay chosen, so no "Default worker" row. */
  required?: boolean
  onChange: (next: WorkerChoice) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const observation = useAgentMenuObservation(TARGET, open, DETECTION)
  const defaultLabel = emptyLabel ?? t('planner.agents.defaultWorker', 'Default worker')
  return (
    <AgentLaunchPicker
      model={observation.model}
      agent={isTuiAgent(value.worker) ? value.worker : null}
      value={draftOf(value)}
      selectAgentOnTab
      emptyLabel={defaultLabel}
      onOpenChange={setOpen}
      choices={
        required
          ? []
          : [
              {
                id: 'default-worker',
                label: defaultLabel,
                leading: true,
                checked: !value.worker,
                onSelect: () => onChange({ worker: null, model: null, effort: null })
              }
            ]
      }
      onPick={(agent, draft) =>
        onChange({
          worker: agent,
          model: draft?.choices.model ?? null,
          effort: draft?.choices.options?.effort ?? null
        })
      }
    />
  )
}
