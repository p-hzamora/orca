import { ImageUp } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { PickedImage } from './import-preview'

const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml'

/** Drop a diagram image here or choose one; shows the image once picked. */
export function ImageDropZone({
  picked,
  running,
  onFile
}: {
  picked: PickedImage | null
  running: boolean
  onFile: (file: File | null | undefined) => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const picker = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  return (
    <div
      data-dragging={dragging}
      className="flex flex-col items-center gap-2 rounded-md border border-dashed border-border p-5 text-center text-sm text-muted-foreground data-[dragging=true]:border-ring data-[dragging=true]:bg-accent/40"
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        void onFile(e.dataTransfer.files[0])
      }}
    >
      {picked ? (
        <img
          alt={t('planner.workflows.import.preview', 'Selected image')}
          src={`data:${picked.mime};base64,${picked.base64}`}
          className="max-h-40 rounded-sm border border-border object-contain"
        />
      ) : (
        <ImageUp aria-hidden className="size-6" />
      )}
      <p className="text-foreground">
        {picked
          ? picked.name
          : t(
              'planner.workflows.import.drop',
              'Drop a diagram image here, paste one, or choose one.'
            )}
      </p>
      <input
        ref={picker}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          void onFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <Button
        type="button"
        variant="outline"
        size="toolbar"
        disabled={running}
        onClick={() => picker.current?.click()}
      >
        {t('planner.workflows.import.choose', 'Choose image…')}
      </Button>
    </div>
  )
}
