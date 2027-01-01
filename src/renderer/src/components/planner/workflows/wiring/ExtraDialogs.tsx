import { GroupDialog, SelectionMenu } from '../group'
import { ImportImageDialog } from '../import'
import type { EditorExtras } from './use-editor-extras'

/** The group menu and dialog, and the import dialog, mounted once beside the editor. */
export function ExtraDialogs(p: { x: EditorExtras; sourceId: string }): React.JSX.Element {
  const { group, importer, taken } = p.x
  return (
    <>
      <SelectionMenu
        anchor={group.anchor}
        disabledReason={group.reason}
        onGroup={group.openDialog}
        onClose={group.closeMenu}
      />
      <GroupDialog
        key={group.dialog.ids.join('|')}
        open={group.dialog.open}
        onOpenChange={(open) => !open && group.closeDialog()}
        preview={group.dialog.preview}
        initialId={group.suggestedId}
        sourceId={p.sourceId}
        taken={taken}
        error={group.dialog.error}
        busy={group.dialog.busy}
        onSubmit={group.submit}
      />
      <ImportImageDialog
        key={importer.open ? 'open' : 'closed'}
        open={importer.open}
        onOpenChange={importer.setOpen}
        takenIds={taken}
        onImported={importer.onImported}
      />
    </>
  )
}
