import { ImageUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { PageSpec } from '../page/page'
import { ShareMenu } from '../share'
import type { EditorExtras } from './use-editor-extras'

export type ToolbarExtrasProps = { x: EditorExtras; hasDraft: boolean; page: PageSpec | null }

/** Import from an image and Share: the editor's extra actions in the toolbar band. */
export function ToolbarExtras({ x, hasDraft, page }: ToolbarExtrasProps): React.JSX.Element {
  const t = useTranslate()
  const { share, importer } = x
  return (
    <>
      <Button variant="outline" size="toolbar" onClick={() => importer.setOpen(true)}>
        <ImageUp /> {t('planner.workflows.import.button', 'Import from image')}
      </Button>
      <ShareMenu
        disabled={!hasDraft}
        fileName={share.fileName}
        getScene={share.getScene}
        page={page}
      />
    </>
  )
}
