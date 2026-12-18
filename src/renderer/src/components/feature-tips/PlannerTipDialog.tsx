import type { JSX } from 'react'
import { CircleCheck, CircleDashed, ShieldCheck } from 'lucide-react'
import type { FeatureTip } from '../../../../shared/feature-education/feature-tips'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { FeatureTipActions } from './FeatureTipActions'
import { getLocalizedFeatureTipCopy } from './feature-tip-localized-copy'
import { FeatureTipDialogFrame } from './FeatureTipDialogFrame'

function PlannerTipVisual(): JSX.Element {
  const t = useTranslate()
  const rows = [
    { icon: CircleCheck, label: t('featureTips.planner.demoSpec', 'Write the spec') },
    { icon: ShieldCheck, label: t('featureTips.planner.demoApprove', 'You approve the design') },
    { icon: CircleDashed, label: t('featureTips.planner.demoBuild', 'Agents build and verify') }
  ]
  return (
    <div className="flex h-full items-center justify-center p-8" aria-hidden>
      <ol className="flex w-full max-w-xs flex-col gap-2">
        {rows.map(({ icon: Icon, label }) => (
          <li
            key={label}
            className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2.5 text-sm"
          >
            <Icon className="size-4 shrink-0 text-muted-foreground" />
            {label}
          </li>
        ))}
      </ol>
    </div>
  )
}

export function PlannerTipDialog({
  open,
  tip,
  primaryBusy,
  onOpenChange,
  onPrimaryAction,
  onSkip
}: {
  open: boolean
  tip: FeatureTip
  primaryBusy: boolean
  onOpenChange: (open: boolean) => void
  onPrimaryAction: () => void
  onSkip: () => void
}): JSX.Element {
  const t = useTranslate()
  const copy = getLocalizedFeatureTipCopy(tip)
  return (
    <FeatureTipDialogFrame
      open={open}
      onOpenChange={onOpenChange}
      onOpenAutoFocus={(event) => event.preventDefault()}
      visual={<PlannerTipVisual />}
    >
      <DialogHeader className="text-left">
        <div className="text-xs font-medium text-muted-foreground">
          {t('featureTips.planner.eyebrow', 'New · Experimental')}
        </div>
        <DialogTitle>{copy.title}</DialogTitle>
        <DialogDescription>{copy.description}</DialogDescription>
      </DialogHeader>
      <DialogFooter className="mt-8">
        <FeatureTipActions
          currentTip={tip}
          primaryBusy={primaryBusy}
          onPrimaryAction={onPrimaryAction}
          onSkip={onSkip}
        />
      </DialogFooter>
    </FeatureTipDialogFrame>
  )
}
