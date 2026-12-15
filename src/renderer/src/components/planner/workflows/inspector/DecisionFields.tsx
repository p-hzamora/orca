import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { SectionTitle } from '../../planner/drawer-parts'
import { decider, type DraftNode } from '../model'
import { cn } from '@/lib/class-names'
import type { Decider } from '../../../../../../shared/planner/planner-types'
import { DeciderBadge } from '../StepBits'

const DECIDERS: Decider[] = ['rule', 'person', 'agent']

/** Who settles an open decision at run time. */
export function SettledBy({
  node,
  branches,
  prompt,
  onChange
}: {
  node: DraftNode
  branches: string[]
  prompt?: string
  onChange: (patch: Partial<DraftNode>) => void
}): React.JSX.Element {
  const t = useTranslate()
  const current = decider(node)
  const choose = (next: Decider): void => {
    if (next === current) {
      return
    }
    if (next === 'rule') {
      onChange({ resolve: branches[0] ?? 'branch', by: null })
    } else {
      onChange({ resolve: null, by: next === 'agent' ? 'agent' : null })
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <SectionTitle>{t('planner.workflows.inspector.settledBy', 'Settled by')}</SectionTitle>
      <div
        role="radiogroup"
        aria-label={t('planner.workflows.inspector.settledBy', 'Settled by')}
        className="grid grid-cols-3 gap-1 rounded-md bg-muted p-0.5"
      >
        {DECIDERS.map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={current === d}
            onClick={() => choose(d)}
            className={cn(
              'flex h-7 items-center justify-center rounded-sm text-xs',
              current === d
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <DeciderBadge decider={d} />
          </button>
        ))}
      </div>
      {current === 'rule' ? (
        <Input
          variant="code"
          aria-label={t('planner.workflows.inspector.resolveRule', 'Resolve rule')}

          placeholder={t(
            'planner.workflows.inspector.resolvePlaceholder',
            'mr if params.merge_request else direct'
          )}
          value={node.resolve ?? ''}
          onChange={(e) => onChange({ resolve: e.target.value })}
        />
      ) : null}
      {current === 'agent' && prompt ? (
        <div className="rounded-md border border-border bg-editor-surface p-2.5">
          <div className="mb-1 text-2xs text-muted-foreground">
            {t(
              'planner.workflows.inspector.briefAdds',
              "The agent's brief adds this step's instructions:"
            )}
          </div>
          <p className="text-xs leading-relaxed whitespace-pre-line">{prompt.trim()}</p>
        </div>
      ) : null}
    </div>
  )
}
