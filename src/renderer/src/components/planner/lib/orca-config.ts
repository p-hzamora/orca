/** Adapter for the `[orca]` table of the project's planner config, read and written by the main process. */
import type { OrcaConfigPort, TargetConfig } from '../../../../../shared/planner/planner-ports'

export class OrcaConfigBridgeError extends Error {
  readonly code: 'config_read_failed' | 'config_write_failed' = 'config_read_failed'
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export class ConfigReadFailed extends OrcaConfigBridgeError {
  override readonly code = 'config_read_failed'
}

export class ConfigWriteFailed extends OrcaConfigBridgeError {
  override readonly code = 'config_write_failed'
}

const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

export async function readOrcaConfig(): Promise<TargetConfig> {
  let body: { repo?: unknown; model?: unknown }
  try {
    body = await window.api.planner.orca.readConfig()
  } catch (error) {
    throw new ConfigReadFailed(reasonOf(error), 0)
  }
  return {
    ...(typeof body.repo === 'string' && body.repo !== '' && { repo: body.repo }),
    ...(typeof body.model === 'string' && body.model !== '' && { model: body.model })
  }
}

export async function saveOrcaConfig(v: Required<TargetConfig>): Promise<void> {
  try {
    await window.api.planner.orca.saveConfig({ repo: v.repo, model: v.model })
  } catch (error) {
    throw new ConfigWriteFailed(reasonOf(error), 0)
  }
}

export const OrcaConfigAdapter: OrcaConfigPort = {
  readConfig: readOrcaConfig,
  saveConfig: saveOrcaConfig
}
