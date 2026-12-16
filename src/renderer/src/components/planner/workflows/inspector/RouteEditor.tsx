import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { OptionSelect } from '../../agents/OptionSelect'
import { SectionTitle } from '../../ui/SectionTitle'
import { isEmpty, SIDES, type Route, type Side } from '../model/route'
import { RotateCcw } from 'lucide-react'
import { Labeled, Hint } from './parts'

/** Where the line attaches and how it bends: the editor's drawing, never written to the workflow. */
export function RouteEditor({
  route,
  onRoute
}: {
  route: Route | undefined
  onRoute: (route: Route | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const set = (end: 'source' | 'target', side: string | null): void => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the select only offers the four sides.
    const next: Route = { ...route, [end]: (side ?? undefined) as Side | undefined }
    onRoute(isEmpty(next) ? null : next)
  }
  const bends = route?.points?.length ?? 0
  const choices = SIDES.map((s) => ({ value: s, label: s }))
  return (
    <div className="flex flex-col gap-2">
      <SectionTitle>{t('planner.workflows.inspector.route', 'Route')}</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        {(['source', 'target'] as const).map((end) => (
          <Labeled
            key={end}
            label={
              end === 'source'
                ? t('planner.workflows.inspector.leavesFrom', 'Leaves from')
                : t('planner.workflows.inspector.arrivesAt', 'Arrives at')
            }
          >
            <OptionSelect
              value={route?.[end] ?? null}
              onChange={(side) => set(end, side)}
              choices={choices}
              emptyLabel={t('planner.workflows.inspector.auto', 'auto')}
            />
          </Labeled>
        ))}
      </div>
      <Hint>
        {bends
          ? t('planner.workflows.inspector.bends', '{{value0}} bend(s) placed by hand. ', {
              value0: bends
            })
          : t('planner.workflows.inspector.routedAuto', 'Routed automatically. ')}
        {t(
          'planner.workflows.inspector.routeHelp',
          'On the canvas, drag an end round its node to pick a side, drag a part of the line to move it, drag a bend to move its corner, double-click the line to split it, and double-click a bend (or press Delete) to remove it.'
        )}
      </Hint>
      <Button variant="outline" size="sm" disabled={isEmpty(route)} onClick={() => onRoute(null)}>
        <RotateCcw /> {t('planner.workflows.inspector.resetRoute', 'Reset route')}
      </Button>
    </div>
  )
}
