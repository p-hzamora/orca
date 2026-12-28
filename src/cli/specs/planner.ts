import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const PLANNER_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['planner'],
    argumentMode: 'passthrough',
    summary: 'Plan and coordinate verifiable work with the orca-planner engine',
    rootHelp: {
      section: 'Agents',
      order: 1,
      summary: 'Plan and coordinate verifiable work (orca-planner engine, needs uv)'
    },
    usage: 'orca planner [orca-planner args...]',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: [
      'Runs `uv run --project <engine> --frozen orca-planner <args>` with the bundled engine (resources/planner), the repo engine in dev, or `orca-planner` on PATH. Arguments, stdout and exit codes pass through unchanged.',
      'Requires `uv` on PATH; Orca prints install guidance (exit 127) and never installs it.',
      'Local only: remote hosts and SSH are not supported in v1.'
    ],
    examples: ['orca planner --version', 'orca planner plan list --json']
  }
]
