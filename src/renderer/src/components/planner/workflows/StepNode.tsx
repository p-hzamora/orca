import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/class-names'
import type { Decider, NodeKind, Profile } from '../../../../../shared/planner/planner-types'
import { DeciderBadge, ProfileBadge } from '../domain/StepBits'
import { ExpandButton } from './SubflowNode'

export type StepNodeData = {
  label: string
  uses: string
  kind: NodeKind
  problem: boolean
  profile?: Profile | null
  decider?: Decider
  /** On a sub-workflow node: expand it in place. */
  onToggle?: () => void
  /** Drawn from a sub-workflow's expansion: shown, never edited. */
  inner?: boolean
}
export type StepFlowNode = Node<StepNodeData, 'step'>

// One handle per side. The canvas runs in loose connection mode, so a drag may start on any
// side; edges themselves attach to whichever side faces the other node (FloatingEdge).
const SIDES = [
  ['t', Position.Top],
  ['r', Position.Right],
  ['b', Position.Bottom],
  ['l', Position.Left]
] as const

export function Handles({ connectable = true }: { connectable?: boolean }): React.JSX.Element {
  return (
    <>
      {SIDES.map(([id, position]) => (
        <Handle
          key={id}
          id={id}
          type="source"
          position={position}
          isConnectable={connectable}
          className={cn('step-handle', !connectable && '!opacity-0')}
        />
      ))}
    </>
  )
}

function Body({ data }: { data: StepNodeData }): React.JSX.Element {
  return (
    <>
      <span className="max-w-full truncate text-[13px] leading-tight font-semibold">
        {data.label}
      </span>
      <span className="max-w-full truncate font-mono text-[10.5px] text-muted-foreground">
        {data.uses}
      </span>
      {(data.profile || data.decider) && (
        <span className="mt-0.5 flex gap-1">
          <ProfileBadge profile={data.profile} />
          {data.decider && <DeciderBadge decider={data.decider} />}
        </span>
      )}
    </>
  )
}

function Shape({
  points,
  color,
  problem,
  selected,
  className,
  children,
  inner
}: {
  inner?: boolean
  points: string
  color: string
  problem: boolean
  selected: boolean
  className: string
  children: ReactNode
}): React.JSX.Element {
  const stroke = problem
    ? 'var(--destructive)'
    : selected
      ? 'var(--callout-note)'
      : `color-mix(in oklab, var(${color}) 75%, transparent)`
  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center text-center text-card-foreground',
        className
      )}
    >
      <svg
        aria-hidden
        className="absolute inset-0 size-full overflow-visible"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <polygon
          points={points}
          fill={`color-mix(in oklab, var(${color}) 14%, var(--card))`}
          stroke={stroke}
          strokeWidth={selected ? 2 : 1.25}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="relative flex max-w-full flex-col items-center gap-0.5">{children}</div>
      <Handles connectable={!inner} />
    </div>
  )
}

/**
 * The node's kind is its shape and tint, after the ISO 5807 flowchart symbols: a process
 * rectangle for a task, a decision diamond, and a manual-operation trapezoid for an approval
 * (a person acts). A node that runs a whole workflow is a predefined process: a rectangle with a
 * second bar inside each side; it can expand in place (see SubflowNode).
 */
export function StepNode({ data, selected }: NodeProps<StepFlowNode>): React.JSX.Element {
  if (data.kind === 'workflow') {
    return (
      <div
        className={cn(
          'relative flex min-h-[60px] w-48 flex-col items-center justify-center gap-0.5 rounded-sm border border-input bg-card px-7 py-2 text-center text-card-foreground shadow-xs',
          data.problem && 'border-destructive',
          selected && 'ring-2 ring-callout-note'
        )}
      >
        <span
          aria-hidden
          className={cn(
            'absolute inset-y-0 left-2.5 w-px bg-input',
            data.problem && 'bg-destructive'
          )}
        />
        <span
          aria-hidden
          className={cn(
            'absolute inset-y-0 right-2.5 w-px bg-input',
            data.problem && 'bg-destructive'
          )}
        />
        <Body data={data} />
        {data.onToggle && (
          <ExpandButton
            expanded={false}
            onToggle={data.onToggle}
            className="absolute top-1 right-3.5"
          />
        )}
        <Handles connectable={!data.inner} />
      </div>
    )
  }
  if (data.kind === 'decision') {
    return (
      <Shape
        inner={data.inner}
        points="50,1 99,50 50,99 1,50"
        color="--callout-important"
        problem={data.problem}
        selected={!!selected}
        className="h-[104px] w-48 px-10"
      >
        <Body data={data} />
      </Shape>
    )
  }
  if (data.kind === 'approval') {
    return (
      <Shape
        inner={data.inner}
        points="1,1 99,1 91,99 9,99"
        color="--agent-question"
        problem={data.problem}
        selected={!!selected}
        className="min-h-[52px] w-48 px-8 py-2"
      >
        <Body data={data} />
      </Shape>
    )
  }
  return (
    <div
      className={cn(
        'flex w-44 flex-col items-center gap-0.5 rounded-md border border-input bg-card px-4 py-2 text-center text-card-foreground shadow-xs',
        data.problem && 'border-destructive',
        selected && 'ring-2 ring-callout-note'
      )}
    >
      <Body data={data} />
      <Handles connectable={!data.inner} />
    </div>
  )
}
