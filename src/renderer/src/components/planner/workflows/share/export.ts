import { pageSize, type PageSpec } from '../page/page'

export type ExportScale = 2 | 4 | 8

const MAX_SIDE = 16_000
const MAX_AREA = 120_000_000

export function exportFileName(id: string, ext: 'svg' | 'png'): string {
  return `${id}.${ext}`
}

function sizeOf(svg: string): { width: number; height: number } {
  const [, , width = 0, height = 0] = (svg.match(/viewBox="([^"]+)"/)?.[1] ?? '')
    .split(' ')
    .map(Number)
  return { width, height }
}

/** The largest scale up to `scale` a canvas can draw the SVG at. */
export function fitScale(width: number, height: number, scale: number): number {
  if (!width || !height) {
    return scale
  }
  return Math.min(
    scale,
    MAX_SIDE / width,
    MAX_SIDE / height,
    Math.sqrt(MAX_AREA / (width * height))
  )
}

/** The SVG drawn on a 2D canvas as a PNG on white. */
export async function svgToPngBlob(svg: string, scale: ExportScale): Promise<Blob> {
  const { width, height } = sizeOf(svg)
  const factor = fitScale(width, height, scale)
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  const image = new Image()
  image.src = url
  const decoded = await image.decode().then(
    () => true,
    () => false
  )
  URL.revokeObjectURL(url)
  if (!decoded) {
    throw new Error('The diagram could not be drawn')
  }
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * factor)
  canvas.height = Math.ceil(height * factor)
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('The diagram could not be drawn')
  }
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
  if (!blob) {
    throw new Error('The diagram could not be drawn')
  }
  return blob
}

/** Prints the SVG on one page from a hidden frame; the print dialog saves it as a PDF. */
export function printSvg(svg: string, page: PageSpec): void {
  document.querySelector('iframe[data-share="pdf"]')?.remove()
  const { width, height } = pageSize(page)
  const frame = document.createElement('iframe')
  frame.dataset.share = 'pdf'
  frame.setAttribute('aria-hidden', 'true')
  frame.className = 'pointer-events-none invisible fixed right-0 bottom-0 size-0 border-0'
  document.body.append(frame)
  const doc = frame.contentDocument
  if (!doc) {
    return
  }
  doc.open()
  doc.write(
    `<!doctype html><html><head><title>Diagram</title><style>@page { size: ${width}mm ${height}mm; margin: ${page.margin}mm; } html, body { margin: 0; height: 100%; } svg { display: block; width: 100%; height: 100%; }</style></head><body>${svg}</body></html>`
  )
  doc.close()
  frame.contentWindow?.focus()
  frame.contentWindow?.print()
}
