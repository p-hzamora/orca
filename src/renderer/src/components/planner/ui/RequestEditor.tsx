import { errorMessage } from '#shared/errors/error-message'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { joinRequest, splitRequest } from '#shared/planner/request-images'

function Thumbnail({ path, onRemove }: { path: string; onRemove: () => void }): React.JSX.Element {
  const t = useTranslate()
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void window.api.planner.readAttachment(path).then((next) => live && setUrl(next))
    return () => {
      live = false
    }
  }, [path])
  const name = path.split(/[\\/]/).pop() ?? path
  return (
    <li className="relative size-20 overflow-hidden rounded-md border border-border bg-muted">
      {url ? (
        <img src={url} alt={name} className="size-full object-cover" />
      ) : (
        <span className="block truncate p-1 text-2xs text-muted-foreground">{name}</span>
      )}
      <Button
        type="button"
        variant="secondary"
        size="icon-xs"
        className="absolute top-1 right-1"
        aria-label={t('planner.request.removeImage', 'Remove image {{value0}}', { value0: name })}
        onClick={onRemove}
      >
        <X aria-hidden />
      </Button>
    </li>
  )
}

/** A request textarea that also takes pasted, dropped or picked images. */
export function RequestEditor({
  value,
  onChange,
  ...textarea
}: Omit<React.ComponentProps<typeof Textarea>, 'value' | 'onChange'> & {
  value: string
  onChange: (value: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const picker = useRef<HTMLInputElement>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const parts = splitRequest(value)
  // Saving is async: read the request as it is when the save lands, not when it started.
  const latest = useRef(value)
  useLayoutEffect(() => {
    latest.current = value
  }, [value])

  const attach = async (files: Iterable<File>): Promise<void> => {
    setFailure(null)
    for (const file of files) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer())
        const path = await window.api.planner.saveAttachment(bytes)
        const current = splitRequest(latest.current)
        latest.current = joinRequest({ ...current, images: [...current.images, path] })
        onChange(latest.current)
      } catch (error) {
        setFailure(errorMessage(error))
      }
    }
  }
  const imagesOf = (list: FileList): File[] =>
    [...list].filter((file) => file.type.startsWith('image/'))
  const take = (event: React.SyntheticEvent, list: FileList): void => {
    const images = imagesOf(list)
    if (images.length > 0 && !textarea.readOnly) {
      event.preventDefault()
      void attach(images)
    }
  }

  return (
    <div
      className="flex flex-col gap-2"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => take(event, event.dataTransfer.files)}
    >
      <Textarea
        {...textarea}
        value={parts.text}
        onChange={(event) => onChange(joinRequest({ ...parts, text: event.target.value }))}
        onPaste={(event) => take(event, event.clipboardData.files)}
      />
      {parts.images.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {parts.images.map((path) => (
            <Thumbnail
              key={path}
              path={path}
              onRemove={() =>
                onChange(joinRequest({ ...parts, images: parts.images.filter((p) => p !== path) }))
              }
            />
          ))}
        </ul>
      ) : null}
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={textarea.readOnly}
          onClick={() => picker.current?.click()}
        >
          <ImagePlus aria-hidden />
          {t('planner.request.addImage', 'Add image')}
        </Button>
        <span className="text-xs text-muted-foreground">
          {t('planner.request.pasteHint', 'or paste or drop one')}
        </span>
        <input
          ref={picker}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          multiple
          hidden
          onChange={(event) => {
            void attach(imagesOf(event.target.files ?? new DataTransfer().files))
            event.target.value = ''
          }}
        />
      </div>
      <p role="alert" className="text-xs text-destructive empty:hidden">
        {failure}
      </p>
    </div>
  )
}
