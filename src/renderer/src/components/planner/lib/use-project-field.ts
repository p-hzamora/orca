import { useState } from 'react'
import { toCliError } from './planner-client'
import { useProjectChoices, type ProjectChoice } from './use-project-choices'

export type ProjectField = {
  /** Absolute path; '' means no project. */
  value: string
  setValue: (path: string) => void
  /** A folder picked with the native dialog that is not a known project. */
  extra: string | undefined
  choices: readonly ProjectChoice[]
  chooseFolder: () => void
  /** Set when the folder dialog failed. */
  pickError: string | null
}

/** State of a "Project" field: starts at the active local workspace; the dialog adds a folder as an option. */
export function useProjectField(): ProjectField {
  const { choices, defaultPath } = useProjectChoices()
  const [value, setValue] = useState(defaultPath ?? '')
  const [extra, setExtra] = useState<string | undefined>(undefined)
  const [pickError, setPickError] = useState<string | null>(null)
  const chooseFolder = (): void => {
    window.api.planner
      .pickFolder()
      .then((picked) => {
        if (picked !== null) {
          setExtra(picked)
          setValue(picked)
        }
      })
      .catch((error: unknown) => setPickError(toCliError(error).message))
  }
  return { value, setValue, extra, choices, chooseFolder, pickError }
}
