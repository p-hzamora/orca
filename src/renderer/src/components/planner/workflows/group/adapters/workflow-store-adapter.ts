import type { WorkflowShow } from '#shared/planner/planner-types'
import { CliFailure, run } from '../../../lib/planner-client'
import type { Issue } from '../../model/workflow-actions'
import {
  WorkflowStoreError,
  type WorkflowRepository,
  type WorkflowValidatorPort
} from '../domain/group-types'

const file = (id: string): string => `${id}.yaml`

async function call(args: string[], files?: Record<string, string>): Promise<void> {
  try {
    await run(args, files ? { files } : undefined)
  } catch (error) {
    throw new WorkflowStoreError(
      'cli',
      error instanceof CliFailure ? error.error.message : String(error)
    )
  }
}

function issuesOf(error: CliFailure): Issue[] {
  const listed = error.error.metadata?.errors
  if (Array.isArray(listed) && listed.length) {
    return listed.map((e: unknown) => {
      const record = typeof e === 'object' && e !== null ? e : {}
      const node = Reflect.get(record, 'node')
      const message = Reflect.get(record, 'message')
      return {
        node: typeof node === 'string' ? node : null,
        message: typeof message === 'string' ? message : error.error.message
      }
    })
  }
  return [{ node: null, message: error.error.message }]
}

/** `opened` is the workflow on screen: it is read and written at that version, in its store. */
export function createWorkflowStoreAdapter(opened?: {
  id: string
  version: number
  layer: string
}): {
  repository: WorkflowRepository
  validator: WorkflowValidatorPort
} {
  const refOf = (id: string): string => (opened?.id === id ? `${id}@${opened.version}` : id)
  const storeOf = (id: string): string[] =>
    opened?.id === id && opened.layer === 'user' ? ['--user'] : []
  const repository: WorkflowRepository = {
    create: (id, yaml, scope) =>
      call(
        [
          'workflow',
          'create',
          id,
          '--from',
          `@file:${file(id)}`,
          '--yes',
          ...(scope === 'user' ? ['--user'] : [])
        ],
        { [file(id)]: yaml }
      ),
    edit: (id, yaml) =>
      call(
        ['workflow', 'edit', refOf(id), '--from', `@file:${file(id)}`, ...storeOf(id), '--yes'],
        { [file(id)]: yaml }
      ),
    remove: (id) => call(['workflow', 'delete', id, '--yes']),
    list: async () => {
      const listing = await run<{ workflows: WorkflowShow[] }>(['workflow', 'list'], {
        quiet: true
      })
      return listing.workflows.map((w) => w.workflow.id)
    },
    read: async (id) => {
      const shown = await run<WorkflowShow>(['workflow', 'show', refOf(id)], { quiet: true })
      return JSON.stringify(shown.workflow)
    }
  }
  const validator: WorkflowValidatorPort = {
    validate: async (yaml) => {
      const name = 'group-check.yaml'
      try {
        await run(['workflow', 'validate', `@file:${name}`], {
          files: { [name]: yaml },
          quiet: true
        })
        return []
      } catch (error) {
        if (error instanceof CliFailure) {
          return issuesOf(error)
        }
        throw new WorkflowStoreError('cli', String(error))
      }
    }
  }
  return { repository, validator }
}
