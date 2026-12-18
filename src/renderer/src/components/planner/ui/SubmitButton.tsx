import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { ButtonKeyHint } from '@/components/ui/ButtonKeyHint'

/** A form's or dialog's main action, also run by Cmd/Ctrl+Enter from anywhere inside it. */
export function SubmitButton({
  children,
  ...props
}: Omit<React.ComponentProps<typeof Button>, 'ref' | 'asChild'>): React.JSX.Element {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const button = ref.current
    const scope = button?.closest<HTMLElement>('form, [role="dialog"]')
    const onKeyDown = (event: KeyboardEvent): void => {
      if (
        event.key === 'Enter' &&
        (event.metaKey || event.ctrlKey) &&
        !event.repeat &&
        !event.isComposing
      ) {
        event.preventDefault()
        button?.click()
      }
    }
    scope?.addEventListener('keydown', onKeyDown)
    return () => scope?.removeEventListener('keydown', onKeyDown)
  }, [])
  return (
    <Button type="submit" {...props} ref={ref}>
      {children}
      <ButtonKeyHint modifierLabel={navigator.userAgent.includes('Mac') ? '⌘' : 'Ctrl'} />
    </Button>
  )
}
