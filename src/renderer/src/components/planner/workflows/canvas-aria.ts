import type { AriaLabelConfig } from '@xyflow/react'

type Translate = (key: string, fallback: string, options?: Record<string, unknown>) => string

/** The canvas's screen-reader texts, from the active language. */
export function canvasAriaLabels(t: Translate): Partial<AriaLabelConfig> {
  return {
    'node.a11yDescription.default': t(
      'planner.workflows.canvas.nodeHelp',
      'Press enter or space to select a node. You can then use the arrow keys to move the node around. Press delete to remove it and escape to cancel.'
    ),
    'node.a11yDescription.keyboardDisabled': t(
      'planner.workflows.canvas.nodeHelpNoKeys',
      'Press enter or space to select a node. Press delete to remove it and escape to cancel.'
    ),
    'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }) =>
      t(
        'planner.workflows.canvas.moved',
        'Moved selected node {{value0}}. New position, x: {{value1}}, y: {{value2}}',
        { value0: direction, value1: x, value2: y }
      ),
    'edge.a11yDescription.default': t(
      'planner.workflows.canvas.edgeHelp',
      'Press enter or space to select an edge. You can then press delete to remove it or escape to cancel.'
    ),
    'controls.ariaLabel': t('planner.workflows.canvas.controls', 'Canvas controls'),
    'controls.zoomIn.ariaLabel': t('planner.workflows.canvas.zoomIn', 'Zoom in'),
    'controls.zoomOut.ariaLabel': t('planner.workflows.canvas.zoomOut', 'Zoom out'),
    'controls.fitView.ariaLabel': t('planner.workflows.canvas.fit', 'Fit view'),
    'handle.ariaLabel': t('planner.workflows.canvas.handle', 'Handle')
  }
}
