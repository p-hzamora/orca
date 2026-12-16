import { Panel } from '@xyflow/react'
import { ChevronDown, Shapes } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'

const fill = (c: string) => `color-mix(in oklab, var(${c}) 14%, var(--card))`
const line = (c: string) => `color-mix(in oklab, var(${c}) 75%, transparent)`

function LegendSymbol({ children }: { children: ReactNode }) {
  return (
    <svg aria-hidden viewBox="0 0 40 24" className="h-5 w-8 shrink-0 overflow-visible">
      {children}
    </svg>
  )
}

/** The flowchart symbols in use, after ISO 5807. */
const ITEMS: { key: string; symbol: ReactNode }[] = [
  {
    key: 'terminator',
    symbol: (
      <rect
        x="2"
        y="5"
        width="36"
        height="14"
        rx="7"
        fill="var(--muted)"
        stroke="var(--muted-foreground)"
      />
    )
  },
  {
    key: 'process',
    symbol: (
      <rect x="2" y="4" width="36" height="16" rx="2" fill="var(--card)" stroke="var(--input)" />
    )
  },
  {
    key: 'decision',
    symbol: (
      <polygon
        points="20,1 39,12 20,23 1,12"
        fill={fill('--callout-important')}
        stroke={line('--callout-important')}
      />
    )
  },
  {
    key: 'manual',
    symbol: (
      <polygon
        points="2,4 38,4 33,20 7,20"
        fill={fill('--agent-question')}
        stroke={line('--agent-question')}
      />
    )
  },
  {
    key: 'predefined',
    symbol: (
      <>
        <rect x="2" y="4" width="36" height="16" rx="1" fill="var(--card)" stroke="var(--input)" />
        <line x1="7" y1="4" x2="7" y2="20" stroke="var(--input)" />
        <line x1="33" y1="4" x2="33" y2="20" stroke="var(--input)" />
      </>
    )
  },
  {
    key: 'expanded',
    symbol: (
      <rect
        x="2"
        y="2"
        width="36"
        height="20"
        rx="2"
        fill="none"
        stroke="var(--ring)"
        strokeDasharray="3 2"
      />
    )
  },
  {
    key: 'branch',
    symbol: (
      <>
        <line x1="2" y1="8" x2="38" y2="8" stroke="var(--status-success)" strokeWidth="1.5" />
        <line x1="2" y1="17" x2="38" y2="17" stroke="var(--destructive)" strokeWidth="1.5" />
      </>
    )
  },
  {
    key: 'loop',
    symbol: (
      <path d="M2 12 H38" stroke="var(--destructive)" strokeWidth="1.5" strokeDasharray="5 3" />
    )
  }
]

const LEGEND_TEXT = (t: Translate): Record<string, { name: string; meaning: string }> => ({
  terminator: {
    name: t('planner.workflows.legend.terminator', 'Terminator'),
    meaning: t('planner.workflows.legend.terminatorMeaning', 'Start and end of the flow')
  },
  process: {
    name: t('planner.workflows.legend.process', 'Process'),
    meaning: t('planner.workflows.legend.processMeaning', 'A task an agent runs')
  },
  decision: {
    name: t('planner.workflows.legend.decision', 'Decision'),
    meaning: t('planner.workflows.legend.decisionMeaning', 'One labelled branch is taken')
  },
  manual: {
    name: t('planner.workflows.legend.manual', 'Manual operation'),
    meaning: t('planner.workflows.legend.manualMeaning', 'An approval: a person acts')
  },
  predefined: {
    name: t('planner.workflows.legend.predefined', 'Predefined process'),
    meaning: t(
      'planner.workflows.legend.predefinedMeaning',
      'A sub-workflow: runs another workflow'
    )
  },
  expanded: {
    name: t('planner.workflows.legend.expanded', 'Expanded sub-workflow'),
    meaning: t(
      'planner.workflows.legend.expandedMeaning',
      'Its nodes drawn in place, entry to exit'
    )
  },
  branch: {
    name: t('planner.workflows.legend.branch', 'Branch'),
    meaning: t('planner.workflows.legend.branchMeaning', 'Yes / no path out of a gate')
  },
  loop: {
    name: t('planner.workflows.legend.loop', 'Loop'),
    meaning: t('planner.workflows.legend.loopMeaning', 'Sends the work back to run again')
  }
})

export function Legend(): React.JSX.Element {
  const t = useTranslate()
  const text = (key: string): { name: string; meaning: string } => LEGEND_TEXT(t)[key]
  const [open, setOpen] = useState(false)
  return (
    <Panel position="bottom-left" className="!m-3 print:hidden">
      <div
        className={cn(
          'rounded-lg border bg-card/95 text-card-foreground shadow-sm backdrop-blur',
          open ? 'w-60' : 'w-auto'
        )}
      >
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium"
        >
          <Shapes className="size-3.5 text-muted-foreground" />
          {t('planner.workflows.legend.title', 'Legend')}
          <ChevronDown
            className={cn('ml-auto size-3.5 transition-transform', !open && '-rotate-90')}
          />
        </button>
        {open && (
          <ul className="space-y-1.5 border-t px-3 py-2">
            {ITEMS.map((i) => (
              <li key={i.key} className="flex items-center gap-2.5">
                <LegendSymbol>{i.symbol}</LegendSymbol>
                <span className="min-w-0 leading-tight">
                  <span className="block text-xs font-medium">{text(i.key).name}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    {text(i.key).meaning}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  )
}
