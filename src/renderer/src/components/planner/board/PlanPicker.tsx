import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { PlanSummary } from '../../../../../shared/planner/planner-types'

function summaryText(p: PlanSummary, t: ReturnType<typeof useTranslate>): string {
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
  return t('planner.board.summary.tasks', '{{count}} tasks', {
    count: Object.values(s).reduce((a, b) => a + b, 0)
  })
}

export function PlanPicker({
  plans,
  selectedId,
  onSelect
}: {
  plans: readonly PlanSummary[]
  selectedId: string | null
  onSelect: (id: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="toolbar"
          aria-label={t('planner.board.plans', 'Plans')}
          disabled={plans.length === 0}
        >
          <span className="max-w-48 truncate font-mono">
            {selectedId ?? t('planner.board.noPlans', 'No plans')}
          </span>
          <ChevronDown className="size-3.5" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <div className="scrollbar-sleek max-h-80 overflow-y-auto">
          <DropdownMenuRadioGroup value={selectedId ?? ''} onValueChange={onSelect}>
            {plans.map((p) => (
              <DropdownMenuRadioItem key={p.id} value={p.id}>
                <span className="font-mono">{p.id}</span>
                <span className="ml-3 text-xs text-muted-foreground">{summaryText(p, t)}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
