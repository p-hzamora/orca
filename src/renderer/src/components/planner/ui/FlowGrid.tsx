import { Background, BackgroundVariant } from '@xyflow/react'

export function CanvasGrid(): React.JSX.Element {
  return (
    <>
      <Background
        id="grid-minor"
        variant={BackgroundVariant.Lines}
        gap={20}
        color="var(--canvas-grid-minor)"
        className="print:hidden"
      />
      <Background
        id="grid-major"
        variant={BackgroundVariant.Lines}
        gap={100}
        color="var(--canvas-grid-major)"
        // The second layer must not paint over the first.
        bgColor="transparent"
        className="print:hidden"
      />
    </>
  )
}
