/** Small pieces every step selector shares: the kind glyph (the shape the diagram draws), the profile badge and the step search. */
import {
  BookOpen,
  Bot,
  Circle,
  Columns3,
  Diamond,
  Eye,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  User,
  type LucideIcon
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type {
  Decider,
  Kind,
  NodeKind,
  Profile,
  StepDefinition,
  WorkflowShow
} from '../../../../../shared/planner/planner-types'

const KIND_TEXT: Record<NodeKind, string> = {
  task: 'text-muted-foreground',
  approval: 'text-agent-question',
  decision: 'text-callout-important',
  workflow: 'text-foreground'
}

export const KINDS: readonly Kind[] = ['task', 'decision', 'approval']

/** A sub-workflow's glyph is the predefined-process symbol: a box with a bar inside each side. */
const GLYPH: Record<NodeKind, LucideIcon> = {
  task: Square,
  decision: Diamond,
  approval: Circle,
  workflow: Columns3
}

export function kindName(kind: NodeKind, t: Translate): string {
  switch (kind) {
    case 'task':
      return t('planner.kind.step', 'Steps')
    case 'decision':
      return t('planner.kind.decision', 'Decisions')
    case 'approval':
      return t('planner.kind.approval', 'Approvals')
    case 'workflow':
      return t('planner.kind.workflow', 'Workflows')
  }
}

export function KindIcon({
  kind,
  className
}: {
  kind: NodeKind
  className?: string
}): React.JSX.Element {
  const Icon = GLYPH[kind]
  return (
    <Icon
      aria-hidden
      className={cn('size-3.5 shrink-0 fill-current/15', KIND_TEXT[kind], className)}
    />
  )
}

const PROFILE_ICON: Record<Profile, LucideIcon> = {
  review: Eye,
  research: BookOpen,
  verify: ShieldCheck
}

const PROFILE_VARIANT: Record<Profile, 'outline' | 'warning' | 'success'> = {
  review: 'outline',
  research: 'warning',
  verify: 'success'
}

export function ProfileBadge({
  profile
}: {
  profile: Profile | null | undefined
}): React.JSX.Element | null {
  const t = useTranslate()
  if (!profile || !(profile in PROFILE_ICON)) {
    return null
  }
  const Icon = PROFILE_ICON[profile]
  const hints: Record<Profile, string> = {
    review: t('planner.profile.review', 'Reviews someone else’s work; changes no files.'),
    research: t(
      'planner.profile.research',
      'Answers from sources and cites them; changes no files.'
    ),
    verify: t('planner.profile.verify', 'Runs every check as written; reports, does not fix.')
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant={PROFILE_VARIANT[profile]}>
          <Icon aria-hidden className="size-3" />
          {profile}
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="bottom">{hints[profile]}</TooltipContent>
    </Tooltip>
  )
}

/** Every word of the query must appear in the item's name or description. */
export function matches(item: { name: string; description?: string }, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) {
    return true
  }
  const text = `${item.name} ${item.description ?? ''}`.toLowerCase()
  return words.every((w) => text.includes(w))
}

const DECIDER_ICON: Record<Decider, LucideIcon> = {
  rule: SlidersHorizontal,
  person: User,
  agent: Bot
}

export function DeciderBadge({ decider }: { decider: Decider }): React.JSX.Element {
  const t = useTranslate()
  const Icon = DECIDER_ICON[decider]
  const hints: Record<Decider, string> = {
    rule: t('planner.decider.rule', 'A resolve rule settles it from the task parameters.'),
    person: t('planner.decider.person', 'A person picks the branch; needs a --hitl task.'),
    agent: t('planner.decider.agent', 'An agent decides from the decision brief and records why.')
  }
  const names: Record<Decider, string> = {
    rule: t('planner.decider.ruleName', 'rule'),
    person: t('planner.decider.personName', 'person'),
    agent: t('planner.decider.agentName', 'agent')
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="outline">
          <Icon aria-hidden className="size-3" />
          {names[decider]}
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="bottom">{hints[decider]}</TooltipContent>
    </Tooltip>
  )
}

/** `in → out` for a step definition, the data it moves, in one line. */
export function dataLine(step: StepDefinition): string | null {
  if (step.kind !== 'task') {
    return null
  }
  return `${step.inputs.join(', ') || '—'} → ${step.outputs.join(', ') || '—'}`
}

/** Every word of the query must appear in the workflow's id, description or interface. */
export function matchesWorkflow(w: WorkflowShow, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const { id, description, inputs = [], outputs = [] } = w.workflow
  const text = [id, description, 'workflow', ...inputs, ...outputs].join(' ').toLowerCase()
  return words.every((word) => text.includes(word))
}

/** Every word of the query must appear in the step's id, description, data names or profile. */
export function matchesStep(step: StepDefinition, query: string): boolean {
  return matches(
    {
      name: step.id,
      description: [
        step.description,
        step.kind,
        step.profile ?? '',
        ...step.inputs,
        ...step.outputs
      ].join(' ')
    },
    query
  )
}
