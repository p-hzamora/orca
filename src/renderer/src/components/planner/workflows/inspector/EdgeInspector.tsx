import { Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { OptionSelect } from '../../agents/OptionSelect'
import { tone } from '../../domain/route-tone'
import { backEdges, decider, isGate, type Draft, type DraftEdge } from '../model/model'
import { Labeled, Hint, Heading } from './parts'

/** One edge: out of a decision or approval it is a branch with a name and a sentence saying when to take it. */
export function EdgeInspector({
  draft,
  edge,
  onDraft,
  onClose,
  children
}: {
  draft: Draft
  edge: DraftEdge
  onDraft: (d: Draft) => void
  onClose: () => void
  children?: React.ReactNode
}): React.JSX.Element | null {
  const t = useTranslate()
  const from = draft.nodes.find((n) => n.id === edge.source)
  const to = draft.nodes.find((n) => n.id === edge.target)
  if (!from || !to) {
    return null
  }
  const back = backEdges(draft).has(`${edge.source}->${edge.target}`)
  const gate = isGate(from.kind)
  const label = edge.label ?? (from.kind === 'approval' ? 'approved' : '')
  const setEdge = (patch: Partial<DraftEdge>, when?: Record<string, string>): void =>
    onDraft({
      ...draft,
      edges: draft.edges.map((e) => (e === edge ? { ...e, ...patch } : e)),
      nodes: when ? draft.nodes.map((n) => (n.id === from.id ? { ...n, when } : n)) : draft.nodes
    })
  const rename = (next: string | null): void => {
    const when = { ...from.when }
    if (label && when[label] !== undefined && next) {
      when[next] = when[label]
      delete when[label]
    }
    setEdge({ label: next }, when)
  }
  const reading = tone(label || null)
  const kind = gate
    ? back
      ? t('planner.workflows.inspector.loopBranch', 'loop branch')
      : t('planner.workflows.inspector.branch', 'branch')
    : t('planner.workflows.inspector.then', 'then')
  const agent = from.kind === 'decision' && decider(from) === 'agent'
  return (
    <div className="flex flex-col gap-4">
      <Heading
        title={`${from.label} → ${to.label}`}
        sub={`${edge.source} → ${edge.target} · ${kind}`}
        onClose={onClose}
      />
      {!gate ? (
        <Hint>
          {back
            ? t(
                'planner.workflows.inspector.taskNoLoop',
                'A task cannot send work back. Route the loop through a decision (for example “Tests pass?”) and label its branches.'
              )
            : t(
                'planner.workflows.inspector.taskThen',
                '{{value0}} runs after {{value1}}. Every edge out of a task runs; to choose between paths, put a decision in between.',
                { value0: to.label, value1: from.label }
              )}
        </Hint>
      ) : (
        <>
          <Labeled label={t('planner.workflows.inspector.branch', 'branch')}>
            {from.kind === 'approval' ? (
              <OptionSelect
                value={label}
                onChange={(v) => rename(v === 'approved' && !back ? null : v)}
                choices={[
                  {
                    value: 'approved',
                    label: t('planner.workflows.inspector.approved', 'approved')
                  },
                  {
                    value: 'rejected',
                    label: t('planner.workflows.inspector.rejected', 'rejected')
                  }
                ]}
                emptyLabel=""
              />
            ) : (
              <Input
                variant="code"

                value={edge.label ?? ''}
                placeholder={t('planner.workflows.inspector.labelPlaceholder', 'pass')}
                onChange={(e) => rename(e.target.value || null)}
              />
            )}
          </Labeled>
          <div className="flex items-center gap-2 text-xs">
            <Badge
              variant={reading === 'yes' ? 'success' : reading === 'no' ? 'destructive' : 'outline'}
            >
              {reading === 'yes'
                ? t('planner.workflows.inspector.readsYes', 'reads as yes')
                : reading === 'no'
                  ? t('planner.workflows.inspector.readsNo', 'reads as no')
                  : t('planner.workflows.inspector.neutral', 'neutral')}
            </Badge>
            {back ? (
              <Badge variant="outline">
                {t('planner.workflows.inspector.loopsBack', 'loops back to {{value0}}', {
                  value0: to.label
                })}
              </Badge>
            ) : null}
          </div>
          <Labeled label={t('planner.workflows.inspector.whenToTake', 'When to take it')}>
            <Textarea
              rows={3}
              placeholder={
                back
                  ? t(
                      'planner.workflows.inspector.whenLoopExample',
                      'A test fails: go back and fix the code.'
                    )
                  : t('planner.workflows.inspector.whenExample', 'Every test passes.')
              }
              value={(label && from.when[label]) || ''}
              disabled={!label}
              onChange={(e) => label && setEdge({}, { ...from.when, [label]: e.target.value })}
            />
            <Hint>
              {agent
                ? t(
                    'planner.workflows.inspector.agentReads',
                    'The agent reads this in its decision brief next to the branch.'
                  )
                : t(
                    'planner.workflows.inspector.personSees',
                    'The person deciding sees this next to the branch.'
                  )}
              {back
                ? ` ${t('planner.workflows.inspector.loopReruns', 'Taking a loop branch runs the target and every step after it again.')}`
                : ''}
            </Hint>
          </Labeled>
        </>
      )}
      {children}
      <Button
        variant="destructive-chip"
        size="sm"
        onClick={() => {
          onDraft({ ...draft, edges: draft.edges.filter((e) => e !== edge) })
          onClose()
        }}
      >
        <Trash2 /> {t('planner.workflows.inspector.removeEdge', 'Remove edge')}
      </Button>
    </div>
  )
}
