export type RightClick = { target: HTMLElement; x: number; y: number }

/** A right-click (not a right-drag) on a picked node, or on the frame drawn over the picks, asks for the group menu. */
export function useSelectionMenu(args: {
  picks: ReadonlySet<string>
  onGroupMenu?: (ids: string[], at: { x: number; y: number }) => void
}): (click: RightClick) => void {
  const { picks, onGroupMenu } = args
  return ({ target, x, y }) => {
    const id = target.closest('.react-flow__node')?.getAttribute('data-id')
    const onFrame = target.closest('.react-flow__nodesselection') !== null && picks.size > 1
    if (onGroupMenu && ((id && picks.has(id)) || onFrame)) {
      onGroupMenu([...picks], { x, y })
    }
  }
}
