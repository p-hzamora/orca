import { useId, useState } from 'react'
import { Bot, FileText, GitBranch, Hand, RotateCcw, ThumbsDown, ThumbsUp } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import type { Task } from '#shared/planner/planner-types'
import type { Card } from './board'
import { ActionError, CopyBlock } from './drawer-parts'
import { GateBranches } from './GateBranches'
import { useStepActions } from './use-step-actions'

type GateCardData = Extract<Card, { type: 'gate' }>

export function GateBody({
  task,
  card,
  onChanged
}: {
  task: Task
  card: GateCardData
  onChanged: () => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const actions = useStepActions({ task: task.id, card, onChanged })
  const { gate } = card
  const waiting = card.column === 'waiting'
  const decider = gate.kind === 'decision' ? (gate.decider ?? 'person') : 'person'
  const agent = decider === 'agent'
  const [brief, setBrief] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const busy = actions.pending !== null
  const options =
    gate.kind === 'approval'
      ? 'rejected' in gate.branches
        ? ['approved', 'rejected']
        : ['approved']
      : [...new Set([...Object.keys(gate.branches), ...Object.keys(gate.loops ?? {})])]
  const loops = Object.keys(gate.loops ?? {}).length
  const rounds = gate.rounds ?? 0
  const limit = gate.max_loops ?? 3
  const intro =
    gate.kind === 'approval'
      ? t('planner.drawer.introApproval', 'A person approves the result before the task continues.')
      : decider === 'rule'
        ? t('planner.drawer.introRule', 'A workflow rule settled this from the task parameters.')
        : agent
          ? loops > 0
            ? t(
                'planner.drawer.introAgentLoop',
                'An agent decides: it reads the decision brief, picks a branch and records why. A loop branch sends the work back to run again.'
              )
            : t(
                'planner.drawer.introAgent',
                'An agent decides: it reads the decision brief, picks a branch and records why. The other branch is skipped.'
              )
          : t('planner.drawer.introPerson', 'Choose a branch; the other branch is skipped.')
  const DeciderIcon = agent ? Bot : decider === 'rule' ? GitBranch : Hand
  const reasonId = useId()
  const reasonRequired = agent
  return (
    <>
      <div className="flex items-start gap-2">
        <p className="flex-1 leading-relaxed">{intro}</p>
        {gate.kind === 'decision' ? (
          <Badge variant="outline">
            <DeciderIcon aria-hidden /> <span className="capitalize">{decider}</span>
          </Badge>
        ) : null}
      </div>
      {gate.step_definition ? (
        <p className="font-mono text-xs text-muted-foreground">{gate.step_definition}</p>
      ) : null}
      {options.length > 1 || gate.kind === 'decision' ? (
        <GateBranches gate={gate} options={options} loops={loops} rounds={rounds} limit={limit} />
      ) : null}
      {gate.resolution ? (
        <div className="flex flex-col gap-1">
          <p className="text-muted-foreground">
            {t('planner.drawer.resolved', 'Resolved: {{value0}}', { value0: gate.resolution })}
          </p>
          {gate.reason ? (
            <blockquote className="border-l-2 border-callout-note/60 pl-2.5 leading-relaxed">
              {gate.reason}
            </blockquote>
          ) : null}
        </div>
      ) : null}
      {brief !== null ? (
        <CopyBlock
          title={t('planner.drawer.decisionBrief', 'Decision brief')}
          label={t('planner.drawer.copyDecisionBrief', 'Copy the decision brief')}
          text={brief}
        />
      ) : null}
      {waiting && (gate.kind === 'decision' || options.includes('rejected')) ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={reasonId} variant="settings">
            {reasonRequired
              ? t(
                  'planner.drawer.reasonRequired',
                  'Reason (required: the agent’s answer, citing evidence)'
                )
              : t('planner.drawer.reasonOptional', 'Reason (optional)')}
          </Label>
          <Textarea
            id={reasonId}
            rows={2}
            required={reasonRequired}
            placeholder={t('planner.drawer.reasonPlaceholder', 'Why this branch')}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      ) : null}
      <ActionError actions={actions} />
      {waiting ? (
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          {gate.kind === 'approval' ? (
            <>
              <Button
                type="button"
                size="sm"
                className="flex-1"
                disabled={busy}
                onClick={() => void actions.approve()}
              >
                <ThumbsUp aria-hidden />
                {t('planner.drawer.approve', 'Approve')}
              </Button>
              {options.includes('rejected') ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  disabled={busy}
                  onClick={() => void actions.decide({ choice: 'rejected', reason })}
                >
                  <ThumbsDown aria-hidden />
                  {t('planner.drawer.reject', 'Reject')}
                </Button>
              ) : null}
            </>
          ) : (
            <>
              {agent ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full"
                  disabled={busy}
                  onClick={() => void actions.loadBrief().then(setBrief)}
                >
                  <FileText aria-hidden />
                  {t('planner.drawer.decisionBrief', 'Decision brief')}
                </Button>
              ) : null}
              {options.map((b) => {
                const spent = (gate.loops?.[b]?.length ?? 0) > 0 && rounds >= limit
                const needsReason = agent && !reason.trim()
                return (
                  <Button
                    key={b}
                    type="button"
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    disabled={busy || needsReason || spent}
                    title={
                      spent
                        ? t('planner.drawer.loopLimit', 'Loop limit reached')
                        : needsReason
                          ? t('planner.drawer.giveReason', 'Give the reason first')
                          : undefined
                    }
                    onClick={() => void actions.decide({ choice: b, reason })}
                  >
                    {gate.loops?.[b]?.length ? (
                      <RotateCcw aria-hidden />
                    ) : (
                      <GitBranch aria-hidden />
                    )}
                    {b}
                  </Button>
                )
              })}
            </>
          )}
        </div>
      ) : null}
    </>
  )
}
