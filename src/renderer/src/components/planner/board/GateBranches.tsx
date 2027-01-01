import { Check, GitBranch, RotateCcw, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { useTranslate } from '@/i18n/use-translate'
import { tone } from '../domain/route-tone'
import { SectionTitle } from '../ui/SectionTitle'
import type { Card } from './board'

/** Each branch of a gate: where it leads, when to take it, and which one was chosen. */
export function GateBranches({
  gate,
  options,
  loops,
  rounds,
  limit
}: {
  gate: Extract<Card, { type: 'gate' }>['gate']
  options: readonly string[]
  loops: number
  rounds: number
  limit: number
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <SectionTitle>{t('planner.drawer.branches', 'Branches')}</SectionTitle>
        {loops > 0 ? (
          <Badge variant={rounds >= limit ? 'destructive' : 'outline'}>
            <RotateCcw aria-hidden />
            {t('planner.drawer.loopRounds', 'loop {{value0}} of {{value1}}', {
              value0: rounds,
              value1: limit
            })}
          </Badge>
        ) : null}
      </div>
      <ul className="flex flex-col gap-1.5">
        {options.map((b) => {
          const back = gate.loops?.[b] ?? []
          const ahead = gate.branches[b] ?? []
          const kind = tone(b)
          return (
            <li key={b} className="flex flex-col gap-0.5 rounded-md bg-muted px-2.5 py-2">
              <div className="flex items-center gap-2">
                {back.length ? (
                  <RotateCcw aria-hidden className="size-3.5 text-callout-note" />
                ) : kind === 'yes' ? (
                  <Check aria-hidden className="size-3.5 text-status-success" />
                ) : kind === 'no' ? (
                  <X aria-hidden className="size-3.5 text-destructive" />
                ) : (
                  <GitBranch aria-hidden className="size-3.5 text-callout-important" />
                )}
                <span className="font-mono">{b}</span>
                <span className="min-w-0 truncate text-muted-foreground">
                  {back.length
                    ? t('planner.drawer.backTo', '↺ back to {{value0}}', {
                        value0: back.join(', ')
                      })
                    : ahead.length
                      ? `→ ${ahead.join(', ')}`
                      : ''}
                </span>
                {gate.resolution === b ? (
                  <Badge variant="success" className="ml-auto">
                    {t('planner.drawer.chosen', 'chosen')}
                  </Badge>
                ) : null}
              </div>
              {gate.when?.[b] ? (
                <p className="pl-5.5 text-xs leading-snug text-muted-foreground">{gate.when[b]}</p>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
