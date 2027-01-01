import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { PlanLink } from '#shared/planner/plan-link-mode'
import { buildLinkView } from '../domain/link-view'
import PlanGraph from './PlanGraph'

const LINKS: readonly PlanLink[] = [
  { fromTask: 'api', toTask: 'ui', outputs: ['contract'], mode: 'after-output', metadata: {} },
  { fromTask: 'ui', toTask: 'docs', outputs: ['screens', 'copy'], mode: 'after-task', metadata: {} }
]

const GRAPH_VIEW = buildLinkView({ taskIds: ['api', 'ui', 'docs'], links: LINKS })

function GraphFixture(): React.JSX.Element {
  return <PlanGraph view={GRAPH_VIEW} />
}

export const graph = defineFixture({
  width: 560,
  render: () => <GraphFixture />
})
