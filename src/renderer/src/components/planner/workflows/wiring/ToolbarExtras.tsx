import { Boxes, ImageUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { PageSpec } from '../page/page'
import { ShareMenu } from '../share'
import type { EditorExtras } from './use-editor-extras'

export type ToolbarExtrasProps = { x: EditorExtras; hasDraft: boolean; page: PageSpec | null }

/** Import from an image, Group selection and Share: the editor's extra actions in the toolbar band. */
export function ToolbarExtras({ x, hasDraft, page }: ToolbarExtrasProps): React.JSX.Element {
  const t = useTranslate()
  const { share, group, importer } = x
  const label = t('planner.workflows.group.button', 'Group selection')
  const blocked =
    group.picks.size === 0
      ? t(
          'planner.workflows.group.pickFirst',
          'Pick steps first: right-drag a box on the canvas, or Shift-click them.'
        )
      : group.reason
  return (
    <>
      <Button variant="outline" size="toolbar" onClick={() => importer.setOpen(true)}>
        <ImageUp /> {t('planner.workflows.import.button', 'Import from image')}
      </Button>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex">
            <Button
              variant="outline"
              size="toolbar"
              aria-label={label}
              aria-disabled={blocked !== null || !hasDraft}
              onClick={() => blocked === null && group.openDialog()}
            >
              <Boxes />
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>{blocked ?? label}</TooltipContent>
      </Tooltip>
      <ShareMenu
        disabled={!hasDraft}
        fileName={share.fileName}
        getScene={share.getScene}
        page={page}
      />
    </>
  )
}
