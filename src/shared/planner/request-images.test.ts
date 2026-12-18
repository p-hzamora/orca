import { describe, expect, it } from 'vitest'
import { joinRequest, splitRequest } from './request-images'

describe('request images', () => {
  it('round-trips text and image paths with spaces, leaving user markdown alone', () => {
    const request =
      'Fix it\n![mine](./a.png)\n\n![pasted image](</home/a b/1.png>)\n![pasted image](<C:\\x\\2.png>)'
    const parts = splitRequest(request)
    expect(parts).toEqual({
      text: 'Fix it\n![mine](./a.png)',
      images: ['/home/a b/1.png', 'C:\\x\\2.png']
    })
    expect(joinRequest(parts)).toBe(request)
  })
})
