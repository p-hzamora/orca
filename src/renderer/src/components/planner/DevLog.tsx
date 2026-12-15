import { useState, useSyncExternalStore } from 'react'
import { Check, Copy } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { CallRecord } from '../../../../shared/planner/planner-types'
import { clearCallLog, getCallLog, subscribeCallLog } from './lib/call-log'

function CopyButton({ text }: { text: string }): React.JSX.Element {
  const t = useTranslate()
  const [copied, setCopied] = useState(false)
  const copy = (): void => {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1500)
      })
      .catch(() => undefined)
  }
  return (
    <Button type="button" variant="ghost" size="xs" onClick={copy}>
      {copied ? (
        <Check className="size-3.5" aria-hidden />
      ) : (
        <Copy className="size-3.5" aria-hidden />
      )}
      <span role="status">
        {copied ? t('planner.devLog.copied', 'Copied') : t('planner.devLog.copy', 'Copy')}
      </span>
    </Button>
  )
}

function resultText(call: CallRecord): string {
  const value = call.ok ? call.result : call.error
  return value === undefined ? '' : JSON.stringify(value, null, 2)
}

function CallRow({ call }: { call: CallRecord }): React.JSX.Element {
  const t = useTranslate()
  const command = call.argv.join(' ')
  return (
    <li className="border-b border-border [content-visibility:auto]">
      <details className="group">
        <summary className="flex cursor-pointer items-center gap-2 px-(--rail-page-gutter) py-1.5 text-xs hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Badge variant={call.ok ? 'success' : 'destructive'}>
            {call.ok ? t('planner.devLog.ok', 'ok') : t('planner.devLog.failed', 'failed')}
          </Badge>
          <code className="min-w-0 flex-1 truncate font-mono">{command}</code>
          <span className="shrink-0 tabular-nums text-muted-foreground">
            {t('planner.devLog.ms', '{{value0}} ms', { value0: call.ms })}
          </span>
        </summary>
        <div className="flex flex-col gap-2 px-(--rail-page-gutter) pb-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium">{t('planner.devLog.command', 'Command')}</span>
            <CopyButton text={command} />
          </div>
          <pre className="overflow-x-auto rounded-md bg-muted p-2 font-mono text-xs">{command}</pre>
          {call.files
            ? Object.entries(call.files).map(([name, text]) => (
                <pre
                  key={name}
                  className="overflow-x-auto rounded-md bg-muted p-2 font-mono text-xs"
                >
                  {t('planner.devLog.file', '@file:{{value0}}', { value0: name })}
                  {text}
                </pre>
              ))
            : null}
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium">{t('planner.devLog.result', 'Result')}</span>
            <CopyButton text={resultText(call)} />
          </div>
          <pre className="max-h-72 overflow-auto rounded-md bg-muted p-2 font-mono text-xs scrollbar-sleek">
            {resultText(call)}
          </pre>
        </div>
      </details>
    </li>
  )
}

/** Every orca-planner call this window made: its arguments and result. CLI output renders as text only. */
export function DevLog(): React.JSX.Element {
  const t = useTranslate()
  const calls = useSyncExternalStore(subscribeCallLog, getCallLog)
  return (
    <section
      aria-label={t('planner.devLog.title', 'Developer CLI log')}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-(--rail-page-gutter) py-1.5">
        <h2 className="text-xs font-medium">{t('planner.devLog.title', 'Developer CLI log')}</h2>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={clearCallLog}
          disabled={calls.length === 0}
        >
          {t('planner.devLog.clear', 'Clear')}
        </Button>
      </div>
      {calls.length === 0 ? (
        <p className="px-(--rail-page-gutter) py-4 text-xs text-muted-foreground">
          {t('planner.devLog.empty', 'No orca-planner calls yet.')}
        </p>
      ) : (
        <ul
          tabIndex={0}
          aria-label={t('planner.devLog.title', 'Developer CLI log')}
          className="min-h-0 flex-1 overflow-auto outline-none scrollbar-sleek focus-visible:ring-2 focus-visible:ring-ring"
        >
          {calls.map((call) => (
            <CallRow key={call.id} call={call} />
          ))}
        </ul>
      )}
    </section>
  )
}
