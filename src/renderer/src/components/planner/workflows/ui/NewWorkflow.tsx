import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { SubmitButton } from '../../ui/SubmitButton'
import { OptionSelect } from '../../agents/OptionSelect'
import type { Scope } from '../model/workflow-actions'

type NewWorkflowProps = {
  taken: string[]
  onCreate: (id: string, scope: Scope) => void
  onCancel: () => void
}

/** The id and store of a workflow about to be drawn. */
export function NewWorkflow({ taken, onCreate, onCancel }: NewWorkflowProps): React.JSX.Element {
  const t = useTranslate()
  const [id, setId] = useState('')
  const [scope, setScope] = useState<Scope>('project')
  const bad = !/^[a-z][a-z0-9_-]*$/.test(id) || taken.includes(id)
  return (
    <form
      className="flex flex-1 flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!bad) {
          onCreate(id, scope)
        }
      }}
    >
      <Input
        variant="code"
        autoFocus
        aria-label={t('planner.workflows.new.id', 'Workflow ID')}
        placeholder={t('planner.workflows.new.idPlaceholder', 'workflow-id')}
        className="h-7 w-44"
        value={id}
        onChange={(e) => setId(e.target.value.toLowerCase())}
      />
      <div className="w-44">
        <OptionSelect
          aria-label={t('planner.workflows.new.store', 'Store')}
          value={scope}
          onChange={(v) => setScope(v === 'user' ? 'user' : 'project')}
          choices={[
            { value: 'project', label: t('planner.workflows.new.project', 'this project') },
            { value: 'user', label: t('planner.workflows.new.user', 'every project (user)') }
          ]}
          emptyLabel=""
        />
      </div>
      <SubmitButton size="toolbar" type="submit" disabled={bad}>
        <Plus /> {t('planner.workflows.new.create', 'Create')}
      </SubmitButton>
      <Button size="toolbar" type="button" variant="ghost-muted" onClick={onCancel}>
        {t('planner.workflows.new.cancel', 'Cancel')}
      </Button>
    </form>
  )
}
