import { SettingsSearchableSelect } from '@/components/settings/form-controls/SettingsSearchableSelect'
import { useTranslate } from '@/i18n/use-translate'
import type { TaskSummary } from '../../../../../shared/planner/planner-types'

function summaryText(p: TaskSummary, t: ReturnType<typeof useTranslate>): string {
  const s = p.statuses
  if (p.next_step === 'review') {
    return t('planner.board.summary.done', 'done')
  }
  if (p.waiting.length) {
    return t('planner.board.summary.waiting', '{{count}} needs you', { count: p.waiting.length })
  }
  if (s.failed) {
    return t('planner.board.summary.failed', '{{count}} failed', { count: s.failed })
  }
  if (s.claimed) {
    return t('planner.board.summary.running', 'running')
  }
  if (p.ready.length) {
    return t('planner.board.summary.ready', '{{count}} ready', { count: p.ready.length })
  }
  return t('planner.board.summary.steps', '{{count}} steps', {
    count: Object.values(s).reduce((a, b) => a + b, 0)
  })
}

export function TaskPicker({
  tasks,
  selectedId,
  onSelect
}: {
  tasks: readonly TaskSummary[]
  selectedId: string | null
  onSelect: (id: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <SettingsSearchableSelect
      compact
      ariaLabel={t('planner.board.tasks', 'Tasks')}
      value={selectedId ?? t('planner.board.noTasks', 'No tasks')}
      disabled={tasks.length === 0}
      searchPlaceholder={t('planner.board.searchTasks', 'Search tasks')}
      groups={[
        {
          key: 'tasks',
          options: tasks.map((p) => ({ value: p.id, label: p.id, detail: summaryText(p, t) }))
        }
      ]}
      onValueChange={onSelect}
    />
  )
}
