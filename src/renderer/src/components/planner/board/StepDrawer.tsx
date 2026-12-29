import { Bot } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from '@/components/ui/sheet'
import { useTranslate } from '@/i18n/use-translate'
import type { Task, TaskEvent } from '#shared/planner/planner-types'
import { ProfileBadge } from '../domain/StepBits'
import { roleLabel, stepWorker, workerLabel, type Card, type Column } from './board'
import { GateBody } from './GateBody'
import { InstancePath } from './InstancePath'
import { StepBody } from './StepBody'

const STATUS_VARIANT = {
  blocked: 'outline',
  ready: 'secondary',
  running: 'warning',
  waiting: 'default',
  failed: 'destructive',
  done: 'success'
} as const satisfies Record<
  Column,
  'outline' | 'secondary' | 'warning' | 'default' | 'destructive' | 'success'
>

export function StepDrawer({
  task,
  card,
  events,
  onClose,
  onChanged
}: {
  task: Task
  card: Card
  events: readonly TaskEvent[]
  onClose: () => void
  onChanged: () => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const status = card.skipped
    ? { label: t('planner.drawer.skipped', 'Skipped'), variant: 'outline' as const }
    : {
        label: t(`planner.board.column.${card.column}`, COLUMN_DEFAULT[card.column]),
        variant: STATUS_VARIANT[card.column]
      }
  const mine = events
    .filter((e) => e.node === card.key)
    .slice(-6)
    .toReversed()
  const def = card.type === 'step' ? card.step.spec : null
  const worker = card.type === 'step' ? workerLabel(stepWorker(card.step)) : null
  // A new status or attempt remounts the body so its fields start from what the CLI recorded.
  const bodyKey = `${card.key}:${card.type === 'step' ? `${card.step.attempts.length}:${card.step.status}` : (card.gate.resolution ?? '')}`
  return (
    <Sheet open onOpenChange={(next) => (next ? undefined : onClose())}>
      <SheetContent side="right" showCloseButton className="w-full sm:max-w-[460px]">
        <div className="border-b border-border">
          <SheetHeader>
            <InstancePath path={card.instance} workflowRef={task.instances?.[card.instance]} />
            <SheetTitle className="break-words">{card.label}</SheetTitle>
            <SheetDescription>
              <span className="font-mono text-xs break-words">
                {def
                  ? (def.step_definition ?? t('planner.drawer.manualStep', 'manual step'))
                  : t('planner.drawer.gateKind', '{{value0}} gate', {
                      value0: card.type === 'gate' ? card.gate.kind : ''
                    })}
                {' · '}
                {card.key}
              </span>
            </SheetDescription>
          </SheetHeader>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 scrollbar-sleek overflow-y-auto p-4 text-[13px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={status.variant}>{status.label}</Badge>
            {def ? <ProfileBadge profile={def.profile} /> : null}
            {worker ? (
              <Badge variant="outline">
                <Bot aria-hidden /> <span className="font-mono">{worker}</span>
              </Badge>
            ) : null}
          </div>
          {def && roleLabel(def) ? (
            <p className="font-mono text-xs text-muted-foreground">{roleLabel(def)}</p>
          ) : null}
          {card.waitsFor.length > 0 ? (
            <p className="text-status-warning-text">
              {t('planner.drawer.waitingFor', 'Waiting for: {{value0}}', {
                value0: card.waitsFor.join(', ')
              })}
            </p>
          ) : null}
          {card.type === 'step' ? (
            <StepBody key={bodyKey} task={task} card={card} onChanged={onChanged} />
          ) : (
            <GateBody key={bodyKey} task={task} card={card} onChanged={onChanged} />
          )}
          {mine.length > 0 ? (
            <section aria-labelledby="planner-drawer-activity" className="flex flex-col gap-1.5">
              <h3
                id="planner-drawer-activity"
                className="text-xs font-semibold text-muted-foreground"
              >
                {t('planner.drawer.activity', 'Activity')}
              </h3>
              <ol className="flex flex-col gap-1 text-xs">
                {mine.map((e) => (
                  <li key={`${e.at}:${e.kind}`} className="flex gap-2">
                    <time dateTime={e.at} className="shrink-0 font-mono text-muted-foreground">
                      {e.at.slice(11, 16)}
                    </time>
                    <span>
                      {e.kind.replaceAll('_', ' ')}
                      {Object.keys(e.detail).length > 0 ? (
                        <span className="text-muted-foreground">
                          {' · '}
                          {Object.entries(e.detail)
                            .map(([k, v]) => `${k} ${v}`)
                            .join(', ')}
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  )
}

const COLUMN_DEFAULT: Record<Column, string> = {
  blocked: 'Blocked',
  ready: 'Ready',
  running: 'In progress',
  waiting: 'Needs you',
  failed: 'Failed',
  done: 'Done'
}
