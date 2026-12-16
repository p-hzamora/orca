export type ClipboardPort = {
  writeText: (text: string) => Promise<void>
  writeImage: (png: Blob | Promise<Blob>) => Promise<void>
}

export const browserClipboard: ClipboardPort = {
  writeText: (text) => navigator.clipboard.writeText(text),
  // The item takes the PNG still being drawn, so the click that asked for it still counts.
  writeImage: (png) => navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
}
