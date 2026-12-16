export type FileSaver = { saveBlob: (blob: Blob, filename: string) => void }

/** Saves through a temporary download link; the object URL is revoked right after the click. */
export const browserFileSaver: FileSaver = {
  saveBlob(blob, filename) {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
