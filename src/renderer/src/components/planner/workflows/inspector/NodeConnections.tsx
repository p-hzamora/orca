import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { OptionSelect } from '../../agents/OptionSelect'
import { SectionTitle } from '../../ui/SectionTitle'
import { addEdge, type Draft, type DraftNode } from '../model/model'
import { Hint } from './parts'

/** The edges in and out of a node, and a picker to connect it to another. */
export function NodeConnections({
  draft,
  node,
  onDraft
}: {
  draft: Draft
  node: DraftNode
  onDraft: (d: Draft) => void
}): React.JSX.Element {
  const t = useTranslate()
  const links = draft.edges.filter((e) => e.source === node.id || e.target === node.id)
  const name = (id: string): string => draft.nodes.find((n) => n.id === id)?.label ?? id
  const targets = draft.nodes.filter(
    (n) => n.id !== node.id && !draft.edges.some((e) => e.source === node.id && e.target === n.id)
  )

  return (
    <div className="flex flex-col gap-1.5">
      <SectionTitle>{t('planner.workflows.inspector.connections', 'Connections')}</SectionTitle>
      {links.length === 0 ? (
        <Hint>{t('planner.workflows.inspector.notConnected', 'Not connected yet.')}</Hint>
      ) : null}
      <ul className="flex flex-col gap-1">
        {links.map((e) => {
          const out = e.source === node.id
          const other = name(out ? e.target : e.source)
          return (
            <li
              key={`${e.source}->${e.target}`}
              className="flex min-h-8 items-center gap-2 text-xs"
            >
              {out ? (
                <ArrowRight aria-hidden className="size-3.5 text-muted-foreground" />
              ) : (
                <ArrowLeft aria-hidden className="size-3.5 text-muted-foreground" />
              )}
              <span className="min-w-0 flex-1 truncate">{other}</span>
              {out && node.kind === 'decision' ? (
                <Input
                  variant="code"
                  aria-label={t('planner.workflows.inspector.branchName', 'Branch name')}
                  className="h-7 w-24"
                  value={e.label ?? ''}
                  onChange={(ev) =>
                    onDraft({
                      ...draft,
                      edges: draft.edges.map((x) =>
                        x === e ? { ...x, label: ev.target.value || null } : x
                      )
                    })
                  }
                />
              ) : null}
              <Button
                variant="ghost-muted-destructive"
                size="icon-xs"
                aria-label={
                  out
                    ? t('planner.workflows.inspector.removeEdgeTo', 'Remove edge to {{value0}}', {
                        value0: other
                      })
                    : t(
                        'planner.workflows.inspector.removeEdgeFrom',
                        'Remove edge from {{value0}}',
                        { value0: other }
                      )
                }
                onClick={() => onDraft({ ...draft, edges: draft.edges.filter((x) => x !== e) })}
              >
                <X />
              </Button>
            </li>
          )
        })}
      </ul>
      <OptionSelect
        aria-label={t('planner.workflows.inspector.connectTo', 'Connect to')}
        value={null}
        onChange={(id) => id && onDraft(addEdge(draft, node.id, id))}
        choices={targets.map((n) => ({ value: n.id, label: n.label }))}
        emptyLabel={t('planner.workflows.inspector.connectToPlaceholder', '→ Connect to…')}
      />
    </div>
  )
}
