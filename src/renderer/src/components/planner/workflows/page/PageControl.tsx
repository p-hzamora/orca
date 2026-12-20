import { useId } from 'react'
import { FileText, Monitor } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import {
  checkPage,
  DEFAULT_PAGE,
  pageSize,
  type Orientation,
  type PageSpec,
  type Preset
} from './page'
import type { Target } from './settings'

type PageControlProps = {
  page: Target
  /** How big the drawing as it stands prints on the page; null on a Free page or the screen. */
  fit: number | null
  disabled?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onChange: (t: Target) => void
}

const short = (p: PageSpec): string =>
  p.preset === 'custom' ? `${pageSize(p).width}×${pageSize(p).height}` : p.preset

const num = (v: string): number => (v === '' ? Number.NaN : Number(v))
const shown = (n: number): string | number => (Number.isNaN(n) ? '' : n)

/** The page the editor lays the flow out for: the screen, Free (one band), or a sheet the flow is folded to fill. */
const ORIENTATIONS: Orientation[] = ['portrait', 'landscape']

const FIELD = 'flex min-w-0 flex-col gap-1.5'

export function PageControl({
  page: target,
  fit,
  disabled,
  open,
  onOpenChange,
  onChange
}: PageControlProps): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const page = target === 'screen' ? null : target
  const p = page ?? DEFAULT_PAGE
  const problems = page ? checkPage(page) : []
  const set = (next: Partial<PageSpec>): void => onChange({ ...p, ...next })
  const choice = target === 'screen' ? 'screen' : page ? page.preset : 'free'
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-label={t('planner.workflows.page.label', 'Page')}
          disabled={disabled}
        >
          {target === 'screen' ? (
            <Monitor />
          ) : (
            <FileText className={cn(page?.orientation === 'landscape' && '-rotate-90')} />
          )}
          <span>
            {target === 'screen'
              ? t('planner.workflows.page.screen', 'Screen')
              : page
                ? short(page)
                : t('planner.workflows.page.free', 'Free')}
          </span>
          {page && fit !== null ? (
            <span className="text-xs text-muted-foreground">{Math.round(fit * 100)}%</span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64">
        <div className="flex flex-col gap-3 p-3 text-sm">
          <div className={FIELD}>
            <Label variant="settings" htmlFor={`${ids}-size`}>
              {t('planner.workflows.page.layoutFor', 'Lay the flow out for')}
            </Label>
            <Select
              value={choice}
              onValueChange={(v) =>
                v === 'free'
                  ? onChange(null)
                  : v === 'screen'
                    ? onChange('screen')
                    : // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the select only offers Preset values.
                      set({ preset: v as Preset })
              }
            >
              <SelectTrigger id={`${ids}-size`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="screen">
                  {t('planner.workflows.page.screen', 'Screen')}
                </SelectItem>
                <SelectItem value="free">{t('planner.workflows.page.free', 'Free')}</SelectItem>
                <SelectItem value="A4">{t('planner.workflows.page.a4', 'DIN A4')}</SelectItem>
                <SelectItem value="A3">{t('planner.workflows.page.a3', 'DIN A3')}</SelectItem>
                <SelectItem value="custom">
                  {t('planner.workflows.page.custom', 'Custom…')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          {!page ? (
            <p className="text-xs text-muted-foreground">
              {target === 'screen'
                ? t(
                    'planner.workflows.page.screenHint',
                    'Folds the flow to the shape of the canvas. Free keeps it on one axis; A4, A3 or Custom fold it for printing.'
                  )
                : t('planner.workflows.page.freeHint', 'One band, as long as the flow.')}
            </p>
          ) : (
            <>
              {page.preset === 'custom' ? (
                <div className="grid grid-cols-2 gap-2">
                  <div className={FIELD}>
                    <Label variant="settings" htmlFor={`${ids}-width`}>
                      {t('planner.workflows.page.width', 'Width (mm)')}
                    </Label>
                    <Input
                      id={`${ids}-width`}
                      type="number"
                      min={1}
                      value={shown(page.width)}
                      onChange={(e) => set({ width: num(e.target.value) })}
                    />
                  </div>
                  <div className={FIELD}>
                    <Label variant="settings" htmlFor={`${ids}-height`}>
                      {t('planner.workflows.page.height', 'Height (mm)')}
                    </Label>
                    <Input
                      id={`${ids}-height`}
                      type="number"
                      min={1}
                      value={shown(page.height)}
                      onChange={(e) => set({ height: num(e.target.value) })}
                    />
                  </div>
                </div>
              ) : null}
              <div className={FIELD}>
                <Label variant="settings" id={`${ids}-orientation`}>
                  {t('planner.workflows.page.orientation', 'Orientation')}
                </Label>
                <ToggleGroup
                  type="single"
                  variant="segmented-card"
                  value={page.orientation}
                  aria-labelledby={`${ids}-orientation`}
                  onValueChange={(v) => {
                    const next = ORIENTATIONS.find((o) => o === v)
                    if (next) {
                      set({ orientation: next })
                    }
                  }}
                >
                  <ToggleGroupItem value="portrait">
                    {t('planner.workflows.page.portrait', 'Portrait')}
                  </ToggleGroupItem>
                  <ToggleGroupItem value="landscape">
                    {t('planner.workflows.page.landscape', 'Landscape')}
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>
              <div className={FIELD}>
                <Label variant="settings" htmlFor={`${ids}-margin`}>
                  {t('planner.workflows.page.margin', 'Margin (mm)')}
                </Label>
                <Input
                  id={`${ids}-margin`}
                  type="number"
                  min={0}
                  value={shown(page.margin)}
                  onChange={(e) => set({ margin: num(e.target.value) })}
                />
              </div>
              {problems.length > 0 ? (
                <ul className="flex flex-col gap-0.5 text-xs text-destructive">
                  {problems.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              ) : (
                <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                  <span>
                    {t('planner.workflows.page.size_mm', '{{value0}} × {{value1}} mm', {
                      value0: pageSize(page).width,
                      value1: pageSize(page).height
                    })}
                  </span>
                  {fit !== null ? (
                    <span>
                      {t('planner.workflows.page.fits', 'Fits at {{value0}}%', {
                        value0: Math.round(fit * 100)
                      })}
                    </span>
                  ) : null}
                </p>
              )}
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
