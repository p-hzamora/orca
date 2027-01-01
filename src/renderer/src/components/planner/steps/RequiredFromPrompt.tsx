import { Badge } from '@/components/ui/badge'
import { useTranslate } from '@/i18n/use-translate'
import { qualified, resolveRequired, type Names, type StepDraft } from '../domain/step-model'
import type { CatalogStatus } from '../mentions'

/** What the prompt's mentions make the step require, as the step file will list it. */
export function RequiredFromPrompt({
  draft,
  names,
  status
}: {
  draft: StepDraft
  names: Names | null
  status: CatalogStatus
}): React.JSX.Element {
  const t = useTranslate()
  const { required, notInstalled, ignored } = resolveRequired(draft, names)
  const tagged = [
    ...required.skills.map((n) => ({
      text: `/${n}`,
      missing: notInstalled.skills.includes(n),
      installedAs: qualified(n, names?.skills).map((q) => `/${q}`)
    })),
    ...required.agents.map((n) => ({
      text: `@${n}`,
      missing: notInstalled.agents.includes(n),
      installedAs: qualified(n, names?.agents).map((q) => `@${q}`)
    }))
  ]
  const skipped = [...ignored.skills.map((n) => `/${n}`), ...ignored.agents.map((n) => `@${n}`)]
  return (
    <div
      role="group"
      aria-label={t('planner.steps.requiredFromPrompt', 'Required from the prompt')}
      className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
    >
      <span>{t('planner.steps.requires', 'Requires:')}</span>
      {tagged.length > 0 ? (
        tagged.map((tag) => (
          <span key={tag.text} className="contents">
            <Badge variant="outline">
              <span className="font-mono">{tag.text}</span>
            </Badge>
            {tag.installedAs.length > 0 ? (
              <span>
                {t('planner.steps.installedAs', 'installed as {{value0}}', {
                  value0: tag.installedAs.join(', ')
                })}
              </span>
            ) : null}
            {tag.missing && tag.installedAs.length === 0 ? (
              <Badge variant="warning">
                {t('planner.steps.notFound', 'not found on this machine')}
              </Badge>
            ) : null}
          </span>
        ))
      ) : (
        <span>{t('planner.steps.requiresNone', 'no skill or agent')}</span>
      )}
      {skipped.length > 0 ? (
        <span>
          {t('planner.steps.notRequired', 'Not installed, not required: {{value0}}', {
            value0: skipped.join(' ')
          })}
        </span>
      ) : null}
      {status === 'unavailable' ? (
        <span>
          {t(
            'planner.steps.catalogUnavailable',
            'Installed skills and agents unavailable: every mention counts.'
          )}
        </span>
      ) : null}
    </div>
  )
}
