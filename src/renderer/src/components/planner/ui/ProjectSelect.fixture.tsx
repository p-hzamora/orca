import { defineFixture } from '../../../component-fixtures/component-fixture'
import { ProjectSelect } from './ProjectSelect'

const noop = (): void => {}
const CHOICES = [
  { path: '/work/alpha', label: 'alpha', kind: 'repo' as const },
  { path: '/work/notes-folder', label: 'notes-folder', kind: 'folder' as const }
]

export const repoPicked = defineFixture({
  width: 420,
  render: () => (
    <ProjectSelect value="/work/alpha" onChange={noop} onChooseFolder={noop} choices={CHOICES} />
  )
})

export const folderWorkspacePicked = defineFixture({
  width: 420,
  render: () => (
    <ProjectSelect
      value="/work/notes-folder"
      onChange={noop}
      onChooseFolder={noop}
      choices={CHOICES}
    />
  )
})

export const noProject = defineFixture({
  width: 420,
  render: () => <ProjectSelect value="" onChange={noop} onChooseFolder={noop} choices={CHOICES} />
})

export const lockedAfterStart = defineFixture({
  width: 420,
  render: () => (
    <ProjectSelect
      value="/work/alpha"
      onChange={noop}
      onChooseFolder={noop}
      choices={CHOICES}
      disabled
      disabledReason="The task has started, so its project cannot change."
    />
  )
})
