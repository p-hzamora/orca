import { useId } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { LinkMode, PlanLink } from '../../../../../shared/planner/plan-link-mode'
import { LinkModeControl } from './LinkModeControl'

type Props = {
  readonly links: readonly PlanLink[]
  readonly editable: boolean
  readonly pending: boolean
  readonly error: string | null
  readonly sealedReason: string | null
  readonly saved: string | null
  onModeChange(from: string, to: string, mode: LinkMode): void
}

/** The links as a table: the keyboard-operable source of truth next to the decorative graph. */
export function PlanLinksTable(props: Props): React.JSX.Element {
  const { links, editable, pending, error, sealedReason, saved, onModeChange } = props
  const t = useTranslate()
  const reasonId = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <div
        className="overflow-x-auto"
        tabIndex={0}
        role="region"
        aria-label={t('planner.planView.linksCaption', 'Links between tasks')}
      >
        <table className="w-full text-left text-xs">
          <caption className="sr-only">
            {t('planner.planView.linksCaption', 'Links between tasks')}
          </caption>
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="py-1 pr-3 font-medium">
                {t('planner.planView.from', 'From')}
              </th>
              <th scope="col" className="py-1 pr-3 font-medium">
                {t('planner.planView.to', 'To')}
              </th>
              <th scope="col" className="py-1 pr-3 font-medium">
                {t('planner.planView.outputs', 'Outputs')}
              </th>
              <th scope="col" className="py-1 font-medium">
                {t('planner.planView.mode', 'Mode')}
              </th>
            </tr>
          </thead>
          <tbody>
            {links.map((link) => (
              <tr key={`${link.fromTask}->${link.toTask}`} className="border-t border-border">
                <td className="py-1.5 pr-3 font-mono">{link.fromTask}</td>
                <td className="py-1.5 pr-3 font-mono">{link.toTask}</td>
                <td className="py-1.5 pr-3 font-mono">{link.outputs.join(', ')}</td>
                <td className="py-1.5">
                  <LinkModeControl
                    from={link.fromTask}
                    to={link.toTask}
                    mode={link.mode}
                    disabled={!editable || pending}
                    describedBy={sealedReason ? reasonId : null}
                    onChange={(mode) => onModeChange(link.fromTask, link.toTask, mode)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sealedReason ? (
        <p id={reasonId} className="text-xs text-muted-foreground">
          {sealedReason}
        </p>
      ) : null}
      <p role="status" className="text-xs text-muted-foreground">
        {saved}
      </p>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
