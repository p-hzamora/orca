import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'

const INSTALL_COMMAND = 'uv tool install orca-planner'

export type PlannerPathsDraft = { cliPath: string; projectFolder: string }

/** Shown when `orca-planner` cannot run: how to install it, and where to point Orca at it and at the project folder. */
export function InstallEmptyState({
  reason,
  guidance,
  cliPath,
  projectFolder,
  onRetry,
  onSave
}: {
  reason: 'missing' | 'failed'
  guidance?: string
  cliPath: string
  projectFolder: string | null
  onRetry: () => void
  onSave: (paths: PlannerPathsDraft) => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const ids = { cli: useId(), folder: useId(), hint: useId() }
  const [draft, setDraft] = useState<PlannerPathsDraft>({
    cliPath,
    projectFolder: projectFolder ?? ''
  })
  const [pending, setPending] = useState(false)

  const submit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    setPending(true)
    onSave(draft)
      .catch(() => undefined)
      .finally(() => setPending(false))
  }

  return (
    <section
      role="status"
      aria-labelledby={`${ids.hint}-title`}
      className="mx-auto flex w-full max-w-lg flex-col gap-4 px-(--rail-page-gutter) py-10"
    >
      <div className="flex flex-col gap-1.5">
        <h2 id={`${ids.hint}-title`} className="text-sm font-semibold text-balance">
          {reason === 'missing'
            ? t('planner.install.missingTitle', 'orca-planner is not installed')
            : t('planner.install.failedTitle', 'orca-planner did not run')}
        </h2>
        <p className="text-xs text-muted-foreground">
          {t(
            'planner.install.body',
            'The Planner drives the orca-planner command-line tool. Install it so it is on your PATH, or enter where it lives, then try again.'
          )}
        </p>
        {guidance ? (
          <pre className="whitespace-pre-wrap rounded-md bg-muted px-2 py-1 font-mono text-xs">
            {guidance}
          </pre>
        ) : (
          <code className="w-fit rounded-md bg-muted px-2 py-1 font-mono text-xs">
            {INSTALL_COMMAND}
          </code>
        )}
      </div>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={ids.cli}>{t('planner.install.cliPath', 'orca-planner path')}</Label>
          <Input
            id={ids.cli}
            value={draft.cliPath}
            onChange={(e) => setDraft({ ...draft, cliPath: e.target.value })}
            autoComplete="off"
            spellCheck={false}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={ids.folder}>{t('planner.install.projectFolder', 'Project folder')}</Label>
          <Input
            id={ids.folder}
            value={draft.projectFolder}
            onChange={(e) => setDraft({ ...draft, projectFolder: e.target.value })}
            autoComplete="off"
            spellCheck={false}
            aria-describedby={ids.hint}
          />
          <p id={ids.hint} className="text-xs text-muted-foreground">
            {t(
              'planner.install.projectHint',
              'The folder the planner works in. Leave empty to use Orca’s folder.'
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="submit" size="toolbar" disabled={pending}>
            {t('planner.install.save', 'Save')}
          </Button>
          <Button type="button" variant="ghost" size="toolbar" onClick={onRetry}>
            {t('planner.install.retry', 'Try again')}
          </Button>
        </div>
      </form>
    </section>
  )
}
