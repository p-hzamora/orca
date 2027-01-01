/** Runs in `pnpm check:changed` when the engine or its scripts change. */
export const PLANNER_ENGINE_CHECK = {
  name: 'planner engine',
  args: ['config/scripts/planner/run-planner-check.mjs'],
  inputs: ['src/cli/planner/engine/', 'config/scripts/planner/']
}
