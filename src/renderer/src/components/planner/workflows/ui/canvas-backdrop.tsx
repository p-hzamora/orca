import { Background, BackgroundVariant } from '@xyflow/react'

/** Canvas grid: fine cells, with a stronger line every fifth one. */
export function CanvasGrid(): React.JSX.Element {
  return (
    <>
      <Background
        id="grid-minor"
        variant={BackgroundVariant.Lines}
        gap={20}
        className="print:hidden"
      />
      <Background
        id="grid-major"
        variant={BackgroundVariant.Lines}
        gap={100}
        color="var(--border)"
        // The second layer must not paint over the first.
        bgColor="transparent"
        className="print:hidden"
      />
    </>
  )
}

/** The box a right-drag draws to pick nodes. */
export function PickBox({
  box
}: {
  box: { x0: number; y0: number; x1: number; y1: number }
}): React.JSX.Element {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute z-10 rounded-sm border border-callout-note bg-callout-note/10"
      style={{
        left: Math.min(box.x0, box.x1),
        top: Math.min(box.y0, box.y1),
        width: Math.abs(box.x1 - box.x0),
        height: Math.abs(box.y1 - box.y0)
      }}
    />
  )
}
