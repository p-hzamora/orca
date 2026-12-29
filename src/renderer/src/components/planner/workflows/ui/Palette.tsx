import { GripVertical, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { StepDefinitionEntry, WorkflowShow } from '#shared/planner/planner-types'
import { SidePanel } from '../../ui/SidePanel'
import { ScopeFilter } from '../../domain/ScopeFilter'
import { inScope, loadScope, saveScope, scopeCounts, type Scope } from '../../domain/scope'
import { shownRef } from '../../domain/step-ref'
import { rolesOf, ROLE_PREFIX, type Draft } from '../model/model'
import { WorkflowSteps } from './WorkflowSteps'
import {
  dataLine,
  KindIcon,
  matchesStep,
  matchesWorkflow,
  ProfileBadge
} from '../../domain/StepBits'

type Tab = 'own' | 'shared' | 'roles' | 'workflows'
const TABS: readonly Tab[] = ['own', 'shared', 'roles', 'workflows']

type PaletteProps = {
  steps: StepDefinitionEntry[]
  workflows: WorkflowShow[]
  /** A step `ID@V`, a role `role:ROLE`, or a workflow `workflow:ID@V`. */
  onAdd: (ref: string) => void
  /** The workflow on screen; null while none is open. */
  draft: Draft | null
  selected: string | null
  onSelect: (nodeId: string) => void
  onEditStep: (stepRef: string) => void
}

const CARD =
  'group relative flex w-full cursor-grab flex-col gap-1 rounded-md border border-border bg-card px-2.5 py-2 pl-6 text-left transition-colors hover:border-input hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none active:cursor-grabbing'

function dragRef(ref: string): (e: React.DragEvent) => void {
  return (e) => {
    e.dataTransfer.setData('application/x-orca-step', ref)
    e.dataTransfer.effectAllowed = 'copy'
  }
}

function Grip(): React.JSX.Element {
  return (
    <GripVertical
      aria-hidden
      className="absolute top-2.5 left-1 size-3.5 text-muted-foreground/40 group-hover:text-muted-foreground"
    />
  )
}

/** This workflow's steps, and what any workflow can use: shared steps, roles and workflows. */
export function Palette({
  steps,
  workflows,
  onAdd,
  draft,
  selected,
  onSelect,
  onEditStep
}: PaletteProps): React.JSX.Element {
  const t = useTranslate()
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<Tab>(draft?.nodes.length === 0 ? 'shared' : 'own')
  const [scope, setScope] = useState<Scope>(loadScope)
  const matched = useMemo(
    () => steps.filter((e) => !e.owner && matchesStep(e.step, query)),
    [steps, query]
  )
  const matchedFlows = useMemo(
    () => workflows.filter((w) => matchesWorkflow(w, query)),
    [workflows, query]
  )
  const counts = scopeCounts(tab === 'workflows' ? matchedFlows : matched)
  const found = matched.filter((e) => inScope(e.layer, scope))
  const foundFlows = matchedFlows.filter((w) => inScope(w.layer, scope))
  const roles = rolesOf(steps.filter((e) => inScope(e.layer, scope) && matchesStep(e.step, query)))
  const empty =
    (tab === 'shared' && found.length === 0) ||
    (tab === 'roles' && roles.length === 0) ||
    (tab === 'workflows' && foundFlows.length === 0)

  return (
    <SidePanel
      side="left"
      storageKey="library"
      label={t('planner.workflows.palette.label', 'Library')}
      defaultWidth={288}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-2 p-2 pt-0">
        <label className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground"
          />
          <Input
            variant="code"
            inset="leadingIcon"
            type="search"
            className="h-8"
            placeholder={t('planner.workflows.palette.search', 'Search steps, workflows…')}
            aria-label={t('planner.workflows.palette.filter', 'Filter')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <Tabs value={tab} onValueChange={(v) => setTab(TABS.find((name) => name === v) ?? 'own')}>
          <TabsList size="segmented" className="w-full">
            <TabsTrigger value="own">
              {t('planner.workflows.palette.own', 'This workflow')}
            </TabsTrigger>
            <TabsTrigger value="shared">
              {t('planner.workflows.palette.shared', 'Shared')}
            </TabsTrigger>
            <TabsTrigger value="roles">{t('planner.workflows.palette.roles', 'Roles')}</TabsTrigger>
            <TabsTrigger value="workflows">
              {t('planner.workflows.palette.workflows', 'Workflows')}
            </TabsTrigger>
          </TabsList>
        </Tabs>
        {tab === 'own' ? (
          <WorkflowSteps
            draft={draft}
            steps={steps}
            query={query}
            selected={selected}
            onSelect={onSelect}
            onEditStep={onEditStep}
          />
        ) : null}
        {tab === 'shared' || tab === 'workflows' ? (
          <ScopeFilter
            value={scope}
            counts={counts}
            onChange={(s) => {
              setScope(s)
              saveScope(s)
            }}
          />
        ) : null}
        {empty ? (
          <p className="px-1 py-2 text-xs text-muted-foreground">
            {t('planner.workflows.palette.empty', 'Nothing matches.')}
          </p>
        ) : null}
        <ul
          hidden={tab === 'own'}
          className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto scrollbar-sleek"
        >
          {tab === 'shared' &&
            found.map((e) => {
              const ref = `${e.step.id}@${e.step.version}`
              const data = dataLine(e.step)
              return (
                <li key={e.step.id}>
                  <button
                    type="button"
                    draggable
                    onDragStart={dragRef(ref)}
                    onClick={() => onAdd(ref)}
                    aria-label={t(
                      'planner.workflows.palette.addStep',
                      'Add {{value0}} ({{value1}})',
                      {
                        value0: e.step.id,
                        value1: e.step.kind
                      }
                    )}
                    title={e.step.description}
                    className={CARD}
                  >
                    <Grip />
                    <span className="flex items-center gap-1.5">
                      <KindIcon kind={e.step.kind} />
                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                        {e.step.id}
                        <span className="font-normal text-muted-foreground">
                          {shownRef(ref, [e]).slice(e.step.id.length)}
                        </span>
                      </span>
                      <ProfileBadge profile={e.step.profile} />
                      <Plus
                        aria-hidden
                        className="size-3.5 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100"
                      />
                    </span>
                    <span className="line-clamp-2 text-xs leading-snug text-muted-foreground">
                      {e.step.description}
                    </span>
                    {data ? (
                      <span className="truncate font-mono text-2xs text-muted-foreground">
                        {data}
                      </span>
                    ) : null}
                  </button>
                </li>
              )
            })}
          {tab === 'roles' &&
            roles.map(({ role, variants }) => (
              <li key={role}>
                <button
                  type="button"
                  draggable
                  onDragStart={dragRef(`${ROLE_PREFIX}${role}`)}
                  onClick={() => onAdd(`${ROLE_PREFIX}${role}`)}
                  aria-label={t('planner.workflows.palette.addRole', 'Add role {{value0}}', {
                    value0: role
                  })}
                  title={t(
                    'planner.workflows.palette.roleHint',
                    'Adds a node whose step is chosen by variant when a task is created.'
                  )}
                  className={cn(CARD, 'border-dashed')}
                >
                  <Grip />
                  <span className="truncate text-[13px] font-medium">{role}</span>
                  <span className="truncate font-mono text-2xs text-muted-foreground">
                    {variants.join(' | ')}
                  </span>
                </button>
              </li>
            ))}
          {tab === 'workflows' &&
            foundFlows.map((w) => {
              const ref = `workflow:${w.workflow.id}@${w.workflow.version}`
              return (
                <li key={w.workflow.id}>
                  <button
                    type="button"
                    draggable
                    onDragStart={dragRef(ref)}
                    onClick={() => onAdd(ref)}
                    aria-label={t(
                      'planner.workflows.palette.addWorkflow',
                      'Add {{value0}} (workflow)',
                      {
                        value0: w.workflow.id
                      }
                    )}
                    title={w.workflow.description}
                    className={CARD}
                  >
                    <Grip />
                    <span className="flex items-center gap-1.5">
                      <KindIcon kind="workflow" />
                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                        {w.workflow.id}
                        <span className="font-normal text-muted-foreground">
                          @{w.workflow.version}
                        </span>
                      </span>
                      <Plus
                        aria-hidden
                        className="size-3.5 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100"
                      />
                    </span>
                    <span className="line-clamp-2 text-xs leading-snug text-muted-foreground">
                      {w.workflow.description}
                    </span>
                  </button>
                </li>
              )
            })}
        </ul>
      </div>
    </SidePanel>
  )
}
