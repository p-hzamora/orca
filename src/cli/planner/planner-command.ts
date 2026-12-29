import { spawnProcess } from '@orca/process-host'
import { join } from 'node:path'
import type { CommandHandler } from '../dispatch/dispatch'
import { stripElectronRunAsNode } from '../runtime/orca-app-executable'
import { getDefaultUserDataPath } from '../runtime/profile/metadata'
import {
  buildPlannerLaunch,
  findPlannerEngineDir,
  readResourcesPath,
  type PlannerLaunch
} from '#shared/planner/planner-launch'
import { plannerHomeEnv } from '#shared/planner/planner-home'

export const PLANNER_UV_MISSING_EXIT_CODE = 127

function missingToolMessage(launch: PlannerLaunch): string {
  if (launch.engineDir) {
    return [
      'orca planner needs `uv` to run the planner engine, but it was not found.',
      'Packaged Orca ships it: reinstall Orca, or install uv yourself (https://docs.astral.sh/uv/) and retry.'
    ].join('\n')
  }
  return [
    'orca planner could not find a planner engine: no bundled engine and no `orca-planner` on PATH.',
    'Reinstall Orca, or put an orca-planner on PATH (for example `uv tool install --editable <engine checkout>`).'
  ].join('\n')
}

export async function runPlanner(args: string[], cwd: string): Promise<number> {
  const homeEnv = await plannerHomeEnv(getDefaultUserDataPath())
  const engineDir = await findPlannerEngineDir()
  const resourcesPath = readResourcesPath()
  const packaged = engineDir !== null && engineDir === join(resourcesPath ?? '', 'planner')
  const launch = await buildPlannerLaunch(args, engineDir, packaged)
  return new Promise((resolveExit) => {
    // Inherited stdio keeps the engine's JSON envelope and exit code byte-for-byte unchanged.
    const child = spawnProcess({
      program: launch.command,
      args: launch.args,
      cwd,
      stdio: 'inherit',
      env: { ...stripElectronRunAsNode(process.env), ...homeEnv, ...launch.env }
    })
    child.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') {
        process.stderr.write(`${missingToolMessage(launch)}\n`)
        resolveExit(PLANNER_UV_MISSING_EXIT_CODE)
        return
      }
      process.stderr.write(`orca planner failed to start ${launch.command}: ${error.message}\n`)
      resolveExit(1)
    })
    child.once('exit', (code, signal) =>
      resolveExit(typeof code === 'number' ? code : signal ? 1 : 0)
    )
  })
}

export const PLANNER_HANDLERS: Record<string, CommandHandler> = {
  planner: async ({ rawArgs, cwd }) => {
    process.exitCode = await runPlanner(rawArgs ?? [], cwd)
  }
}
