import type { HandlerGroup } from '../dispatch/handler-group-manifest'

export const PLANNER_HANDLER_GROUP: HandlerGroup = {
  name: 'planner',
  keys: ['planner'],
  load: async () => (await import('./planner.js')).PLANNER_HANDLERS
}
