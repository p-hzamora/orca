import { useEffect, useEffectEvent, useReducer, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { SubmitButton } from '../../ui/SubmitButton'
import { importImagePreview, importImageSave, toCliError } from '../../lib/planner-client'
import { WORKFLOW_ID } from '../group/domain/group'
import {
  draftIdFor,
  imageFromClipboard,
  MAX_IMAGE_BYTES,
  readPicked,
  withBranchLabels,
  type ImageProblem,
  type ImportedDraft,
  type PickedImage
} from './import-preview'
import { ImageDropZone } from './ImageDropZone'
import { ImportedPreview } from './ImportedPreview'
import { initialReaderState, readerReducer, type ImageReader } from './import-reader-state'

export type ImportImageDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  takenIds: ReadonlySet<string>
  reader?: ImageReader
  save?: typeof importImageSave
  onImported: (draft: ImportedDraft) => void
}

const EDITABLE =
  'input:not([type=file]), textarea, select, [contenteditable]:not([contenteditable=false])'

/** Pick, drop or paste a diagram image; an Orca worker reads it into a new draft workflow. Key it per opening. */
export function ImportImageDialog(props: ImportImageDialogProps): React.JSX.Element {
  const { open, onOpenChange, takenIds, onImported } = props
  const { reader = importImagePreview, save = importImageSave } = props
  const t = useTranslate()
  const abort = useRef<AbortController | null>(null)
  const [state, dispatch] = useReducer(readerReducer, initialReaderState)
  const [picked, setPicked] = useState<PickedImage | null>(null)
  const [problem, setProblem] = useState<ImageProblem | null>(null)
  const [id, setId] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const take = async (file: File | null | undefined): Promise<void> => {
    if (!file) {
      return
    }
    const image = await readPicked(file)
    if ('problem' in image) {
      setProblem(image.problem)
      return
    }
    setProblem(null)
    setPicked(image)
    setId(draftIdFor(image.name, takenIds))
    dispatch({ type: 'reset' })
  }

  const onPaste = useEffectEvent((e: ClipboardEvent) => {
    const target = e.target instanceof Element ? e.target : null
    if (target?.closest(EDITABLE) || !e.clipboardData) {
      return
    }
    const file = imageFromClipboard(e.clipboardData)
    if (file) {
      e.preventDefault()
      void take(file)
    }
  })
  useEffect(() => {
    if (!open) {
      return undefined
    }
    const listener = (e: ClipboardEvent): void => onPaste(e)
    document.addEventListener('paste', listener)
    return () => document.removeEventListener('paste', listener)
  }, [open])

  const convert = (): void => {
    if (!picked || state.kind === 'running') {
      return
    }
    const controller = new AbortController()
    abort.current = controller
    dispatch({ type: 'start' })
    reader(
      { name: picked.name, base64: picked.base64 },
      {
        signal: controller.signal,
        onProgress: (p) => dispatch({ type: 'progress', ...p })
      }
    ).then(
      (result) => dispatch({ type: 'done', result }),
      (error: unknown) =>
        controller.signal.aborted
          ? dispatch({ type: 'cancel' })
          : dispatch({ type: 'fail', error: toCliError(error) })
    )
  }

  const finish = (): void => {
    if (state.kind !== 'done' || !picked) {
      return
    }
    setSaving(true)
    setSaveError(null)
    save(state.result.mermaid, id, picked.name).then(
      (saved) => {
        setSaving(false)
        onImported({ id, mermaid: state.result.mermaid, result: saved })
      },
      (error: unknown) => {
        setSaving(false)
        setSaveError(toCliError(error).message)
      }
    )
  }

  const close = (next: boolean): void => {
    if (!next) {
      abort.current?.abort()
    }
    onOpenChange(next)
  }

  const problemText: Record<ImageProblem, string> = {
    'not-image': t(
      'planner.workflows.import.notImage',
      'Choose a PNG, JPEG, WEBP, GIF or SVG image.'
    ),
    'too-large': t('planner.workflows.import.tooLarge', 'The image is larger than {{value0}} MB.', {
      value0: MAX_IMAGE_BYTES / (1024 * 1024)
    }),
    empty: t('planner.workflows.import.empty', 'The file is empty.'),
    'read-failed': t('planner.workflows.import.readFailed', 'The file could not be read.')
  }
  const idBad = !WORKFLOW_ID.test(id) || takenIds.has(id)
  const done = state.kind === 'done' ? withBranchLabels(state.result) : null

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (state.kind === 'done') {
              if (!idBad) {
                finish()
              }
            } else {
              convert()
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {t('planner.workflows.import.title', 'Import a workflow from an image')}
            </DialogTitle>
            <DialogDescription>
              {t(
                'planner.workflows.import.body',
                "The image goes to the Orca worker's Claude session, not the API, unless the API reader is configured."
              )}
            </DialogDescription>
          </DialogHeader>

          <ImageDropZone picked={picked} running={state.kind === 'running'} onFile={take} />

          {problem && (
            <p role="alert" className="text-sm text-destructive">
              {problemText[problem]}
            </p>
          )}

          <div aria-busy={state.kind === 'running'} className="grid gap-2">
            {state.kind === 'running' && (
              <p role="status" className="text-sm text-muted-foreground">
                {t(
                  'planner.workflows.import.reading',
                  'Reading the image… check {{value0}}, {{value1}} s',
                  { value0: state.attempt, value1: Math.round(state.elapsedMs / 1000) }
                )}
              </p>
            )}
            {state.kind === 'failed' && (
              <div role="alert" className="grid gap-1 text-sm text-destructive">
                <p>{state.error.message}</p>
                {state.error.next_steps?.map((step) => (
                  <p key={step} className="text-xs text-muted-foreground">
                    {step}
                  </p>
                ))}
              </div>
            )}
            {done && (
              <ImportedPreview
                done={done}
                id={id}
                idBad={idBad}
                saveError={saveError}
                onId={setId}
              />
            )}
          </div>

          <DialogFooter>
            {state.kind === 'running' ? (
              <Button type="button" variant="ghost-muted" onClick={() => abort.current?.abort()}>
                {t('planner.workflows.import.cancelReading', 'Cancel reading')}
              </Button>
            ) : (
              <Button type="button" variant="ghost-muted" onClick={() => close(false)}>
                {t('planner.workflows.import.cancel', 'Cancel')}
              </Button>
            )}
            {state.kind === 'done' ? (
              <SubmitButton type="submit" disabled={idBad || saving} aria-busy={saving}>
                {t('planner.workflows.import.create', 'Create draft')}
              </SubmitButton>
            ) : (
              <SubmitButton type="submit" disabled={!picked || state.kind === 'running'}>
                {t('planner.workflows.import.convert', 'Convert')}
              </SubmitButton>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
