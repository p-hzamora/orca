import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { copyClipboardText } from '@/lib/clipboard/copy-clipboard-text'
import type { TaskActions } from './use-task-actions'

export function SectionTitle({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <h3 className="text-xs font-semibold text-muted-foreground">{children}</h3>
}

export function ActionError({ actions }: { actions: TaskActions }): React.JSX.Element | null {
  if (!actions.error) {
    return null
  }
  return (
    <div role="alert" className="flex flex-col gap-0.5 text-xs text-destructive">
      <p className="break-words">{actions.error.message}</p>
      {(actions.error.next_steps ?? []).map((step) => (
        <p key={step} className="text-muted-foreground">
          {step}
        </p>
      ))}
    </div>
  )
}

export function CopyBlock({
  title,
  label,
  text,
  code
}: {
  title: string
  label: string
  text: string
  code?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const [copied, setCopied] = useState(false)
  const copy = async (): Promise<void> => {
    const ok = await copyClipboardText({
      text,
      failureMessage: t('planner.drawer.copyFailed', 'Could not copy to the clipboard')
    })
    setCopied(ok)
  }
  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <SectionTitle>{title}</SectionTitle>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          aria-label={label}
          onClick={() => void copy()}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {t('planner.drawer.copy', 'Copy')}
        </Button>
        <span role="status" className="sr-only">
          {copied ? t('planner.drawer.copied', 'Copied') : ''}
        </span>
      </div>
      {code ? (
        <code className="rounded-md bg-muted p-2.5 font-mono text-2xs break-all">{text}</code>
      ) : (
        <pre className="scrollbar-sleek max-h-64 overflow-auto rounded-md bg-muted p-2.5 font-mono text-2xs whitespace-pre-wrap">
          {text}
        </pre>
      )}
    </section>
  )
}
