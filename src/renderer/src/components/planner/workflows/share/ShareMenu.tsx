import { errorMessage } from '#shared/errors/error-message'
import { Copy, FileImage, FileText, PenTool, Share2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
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

/** The Share button: save or copy the diagram as drawn, as SVG, PNG or a printed PDF page. */
export function ShareMenu(props: ShareMenuProps): React.JSX.Element {
  const { disabled, fileName, getScene, page = null } = props
  const { saver = browserFileSaver, clipboard = browserClipboard } = props
  const t = useTranslate()
  const [scale, setScale] = useState<ExportScale>(4)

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

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="toolbar"
          disabled={disabled}
          aria-label={t('planner.workflows.share.button', 'Share')}
        >
          <Share2 />
          <span className="hidden lg:inline">{t('planner.workflows.share.button', 'Share')}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel>{t('planner.workflows.share.vector', 'SVG vector')}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={saveSvg}>
          <PenTool />
          {t('planner.workflows.share.saveSvg', 'Save SVG')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={copySvg}>
          <Copy />
          {t('planner.workflows.share.copySvg', 'Copy SVG')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{t('planner.workflows.share.image', 'PNG image')}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={savePng}>
          <FileImage />
          {t('planner.workflows.share.savePng', 'Save PNG')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={copyPng}>
          <Copy />
          {t('planner.workflows.share.copyPng', 'Copy PNG')}
        </DropdownMenuItem>
        <DropdownMenuRadioGroup value={String(scale)} onValueChange={(v) => setScale(scaleOf(v))}>
          {SCALES.map((s) => (
            <DropdownMenuRadioItem key={s} value={String(s)} onSelect={(e) => e.preventDefault()}>
              {t('planner.workflows.share.scale', 'PNG size {{value0}}×', { value0: s })}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={print}>
          <FileText />
          {t('planner.workflows.share.print', 'Print / save as PDF')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
