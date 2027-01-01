/** Pasted images travel in a task request as markdown lines the editor shows as thumbnails. */
const IMAGE_LINE = /^!\[pasted image\]\(<([^<>]+)>\)$/

export type RequestParts = { text: string; images: string[] }

export function splitRequest(request: string): RequestParts {
  const text: string[] = []
  const images: string[] = []
  for (const line of request.split('\n')) {
    const path = IMAGE_LINE.exec(line.trim())?.[1]
    if (path) {
      images.push(path)
    } else {
      text.push(line)
    }
  }
  return { text: images.length > 0 ? text.join('\n').replace(/\n+$/, '') : request, images }
}

export function joinRequest({ text, images }: RequestParts): string {
  if (images.length === 0) {
    return text
  }
  const lines = images.map((path) => `![pasted image](<${path}>)`).join('\n')
  return text === '' ? lines : `${text}\n\n${lines}`
}
