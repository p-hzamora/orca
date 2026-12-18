import { cn } from '@/lib/class-names'

/** Frosted glass with a hairline and deep shadow, so a floating toolbar stands out over any content. */
export const floatingToolbarSurface =
  'flex w-max items-center gap-1 rounded-xl border border-floating-border bg-floating-surface p-1 text-xs text-popover-foreground shadow-[0_10px_27px_rgba(0,0,0,0.27),0_1px_2px_rgba(0,0,0,0.12)] backdrop-blur-[14px] backdrop-saturate-[1.4] dark:shadow-[0_10px_27px_rgba(0,0,0,0.27),0_1px_2px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.08)]'

export function floatingToolbarButtonClass(pressed: boolean): string {
  return cn(
    'flex h-6.5 items-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-popover focus-visible:outline-none aria-disabled:opacity-50 disabled:opacity-50',
    pressed
      ? 'bg-theme-accent-fill text-theme-accent-foreground shadow-[0_2px_8px_color-mix(in_srgb,var(--color-theme-accent-fill)_55%,transparent)]'
      : 'text-popover-foreground/80 enabled:hover:bg-accent/70 enabled:hover:text-popover-foreground'
  )
}

export function FloatingToolbarSeparator({ className }: { className?: string }): React.JSX.Element {
  return (
    <span
      aria-hidden
      className={cn('mx-0.5 h-4 w-px shrink-0 bg-black/14 dark:bg-white/16', className)}
    />
  )
}
