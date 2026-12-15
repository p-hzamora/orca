import { toast } from 'sonner'
import type { CliError } from '../../../../../shared/planner/planner-types'

export function toastOk(title: string): void {
  toast.success(title)
}

/** Errors stay until dismissed: the next steps are worth reading. */
export function toastError(error: CliError): void {
  toast.error(error.message, {
    description: [error.code, ...(error.next_steps ?? [])].join(' · '),
    duration: Infinity,
    closeButton: true
  })
}
