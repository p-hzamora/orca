import { errorMessage } from '#shared/errors/error-message'
import { Copy, FileImage, FileText, PenTool, Share2, type LucideIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import { toastError, toastOk } from '../../lib/toasts'
import { PX_PER_MM, type PageSpec } from '../page/page'
import { browserClipboard, type ClipboardPort } from './clipboard'
import { exportFileName, printSvg, svgToPngBlob, type ExportScale } from './export'
import { browserFileSaver, type FileSaver } from './file-saver'
import { sceneBounds, type Scene } from './scene'
import { renderSvg } from './svg'

export type ShareMenuProps = {
  disabled: boolean
  /** The workflow ID: the base of the file name. */
  fileName: string
  getScene: () => Scene | null
  /** The page the editor lays out for; null on a Free page. */
  page?: PageSpec | null
  saver?: FileSaver
  clipboard?: ClipboardPort
}

const SCALES: readonly ExportScale[] = [2, 4, 8]

function scaleOf(value: string): ExportScale {
  return value === '2' ? 2 : value === '8' ? 8 : 4
}

/** One download format: the row saves it; `children` are its extra controls. */
function FormatRow({
  icon: Icon,
  title,
  hint,
  onSave,
  children
}: {
  icon: LucideIcon
  title: string
  hint: string
  onSave: () => void
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <li className="flex items-center gap-2">
      <button
        type="button"
        onClick={onSave}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-md p-2 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
          <Icon aria-hidden className="size-4 text-muted-foreground" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-medium">{title}</span>
          <span className="block text-xs text-muted-foreground">{hint}</span>
        </span>
      </button>
      {children}
    </li>
  )
}

/** The Share button: save or copy the diagram as drawn, as SVG, PNG or a printed PDF page. */
export function ShareMenu(props: ShareMenuProps): React.JSX.Element {
  const { disabled, fileName, getScene, page = null } = props
  const { saver = browserFileSaver, clipboard = browserClipboard } = props
  const t = useTranslate()
  const [scale, setScale] = useState<ExportScale>(4)
  const titleId: string = useId()

  const failed = (what: string, error: unknown): void =>
    toastError({
      code: 'SHARE',
      message: what,
      next_steps: [errorMessage(error)]
    })

  const svgNow = (): string | null => {
    const scene = getScene()
    return scene ? renderSvg(scene) : null
  }

  const saveSvg = (): void => {
    const svg = svgNow()
    if (svg) {
      saver.saveBlob(
        new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
        exportFileName(fileName, 'svg')
      )
    }
  }
  const copySvg = (): void => {
    const svg = svgNow()
    if (svg) {
      clipboard.writeText(svg).then(
        () => toastOk(t('planner.workflows.share.copiedSvg', 'Diagram copied as SVG')),
        (e: unknown) =>
          failed(t('planner.workflows.share.copyFailed', 'Could not copy the diagram'), e)
      )
    }
  }
  const savePng = (): void => {
    const svg = svgNow()
    if (svg) {
      svgToPngBlob(svg, scale).then(
        (blob) => saver.saveBlob(blob, exportFileName(fileName, 'png')),
        (e: unknown) =>
          failed(t('planner.workflows.share.pngFailed', 'Could not draw the diagram'), e)
      )
    }
  }
  const copyPng = (): void => {
    const svg = svgNow()
    if (svg) {
      clipboard.writeImage(svgToPngBlob(svg, scale)).then(
        () => toastOk(t('planner.workflows.share.copiedPng', 'Diagram copied as PNG')),
        (e: unknown) =>
          failed(t('planner.workflows.share.copyFailed', 'Could not copy the diagram'), e)
      )
    }
  }
  const print = (): void => {
    const scene = getScene()
    if (!scene) {
      return
    }
    const b = sceneBounds(scene)
    const w = (b.width + 48) / PX_PER_MM + 20
    const h = (b.height + 48) / PX_PER_MM + 20
    printSvg(
      renderSvg(scene),
      page ?? {
        preset: 'custom',
        width: Math.round(w),
        height: Math.round(h),
        orientation: w >= h ? 'landscape' : 'portrait',
        margin: 10
      }
    )
  }

  const svgTitle = t('planner.workflows.share.vector', 'SVG vector')
  const pngTitle = t('planner.workflows.share.image', 'PNG image')
  const copySvgLabel = t('planner.workflows.share.copySvg', 'Copy SVG')
  const copyPngLabel = t('planner.workflows.share.copyPng', 'Copy PNG')

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="toolbar"
          disabled={disabled}
          aria-label={t('planner.workflows.share.button', 'Share')}
        >
          <Share2 />
          <span className="hidden lg:inline">{t('planner.workflows.share.button', 'Share')}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        tone="panel"
        side="bottom"
        align="end"
        collisionPadding={8}
        aria-labelledby={titleId}
        className="w-96 max-w-[calc(100vw-1rem)]"
      >
        <div className="flex flex-col gap-3 p-3">
          <div className="flex flex-col gap-1">
            <h2 id={titleId} className="text-sm font-semibold">
              {t('planner.workflows.share.title', 'Share diagram')}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t('planner.workflows.share.description', 'The diagram as it is laid out now')}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <h3 className="text-xs font-medium text-muted-foreground">
              {t('planner.workflows.share.downloadAs', 'Download as')}
            </h3>
            <ul className="flex flex-col">
              <FormatRow
                icon={FileImage}
                title={pngTitle}
                hint={t('planner.workflows.share.imageHint', 'A picture, for chats and documents')}
                onSave={savePng}
              >
                <ToggleGroup
                  type="single"
                  variant="segmented-pill"
                  size="sm"
                  value={String(scale)}
                  onValueChange={(v) => v && setScale(scaleOf(v))}
                  aria-label={t('planner.workflows.share.pngSize', 'PNG size')}
                >
                  {SCALES.map((s) => (
                    <ToggleGroupItem key={s} value={String(s)}>
                      {s}×
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={copyPngLabel}
                  title={copyPngLabel}
                  onClick={copyPng}
                >
                  <Copy />
                </Button>
              </FormatRow>
              <FormatRow
                icon={PenTool}
                title={svgTitle}
                hint={t(
                  'planner.workflows.share.vectorHint',
                  'Sharp at any size; opens in design tools'
                )}
                onSave={saveSvg}
              >
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={copySvgLabel}
                  title={copySvgLabel}
                  onClick={copySvg}
                >
                  <Copy />
                </Button>
              </FormatRow>
              <FormatRow
                icon={FileText}
                title={t('planner.workflows.share.pdf', 'PDF document')}
                hint={t(
                  'planner.workflows.share.pdfHint',
                  'One page of the chosen size, from the print dialog'
                )}
                onSave={print}
              />
            </ul>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
