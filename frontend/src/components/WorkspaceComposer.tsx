import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Clipboard, Paperclip, Plus, X } from 'lucide-react'
import { motion } from 'motion/react'

import type { UploadProgress } from '../api'

type Attachment = { id: number; file: File }
type AttachmentUpload = { attachmentId: number; index: number; total: number; progress: UploadProgress }
export type SaveDraft = {
  text: string
  attachments: Attachment[]
  onUploadProgress: (upload: AttachmentUpload) => void
  onUploaded: (id: number) => void
}

type WorkspaceComposerProps = {
  onSave: (draft: SaveDraft) => Promise<void>
  saving: boolean
  disabled: boolean
  previewOpen: boolean
}

const configuredFileLimitMiB = Number(import.meta.env.VITE_MAX_FILE_MIB)
const fileLimitMiB = Number.isInteger(configuredFileLimitMiB) && configuredFileLimitMiB >= 1 && configuredFileLimitMiB <= 1024
  ? configuredFileLimitMiB
  : 25
const fileLimit = fileLimitMiB * 1024 * 1024
const noteLimit = 10000
const captionLimit = 500
const clipboardLabel = 'Вставить из буфера обмена'

export const composerLayoutTransition = {
  layout: { type: 'spring', stiffness: 360, damping: 38 },
} as const

async function readClipboard() {
  const clipboard = navigator.clipboard
  if (!clipboard?.read && !clipboard?.readText) throw new Error('Clipboard unavailable')
  if (!clipboard.read) return { text: await clipboard.readText(), files: [] }
  const items = await clipboard.read()
  const files: File[] = []
  const text: string[] = []
  for (const item of items) {
    const imageType = item.types.find(type => type === 'image/png' || type === 'image/jpeg' || type === 'image/webp')
    if (imageType) {
      const blob = await item.getType(imageType)
      files.push(new File([blob], 'Из буфера.' + imageType.split('/')[1], { type: imageType }))
    } else if (item.types.includes('text/plain')) {
      text.push(await (await item.getType('text/plain')).text())
    }
  }
  return { text: text.join('\n'), files }
}

export function WorkspaceComposer({ onSave, saving, disabled, previewOpen }: WorkspaceComposerProps) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [upload, setUpload] = useState<AttachmentUpload | null>(null)
  const [uploadConfirmation, setUploadConfirmation] = useState('')
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const [pasting, setPasting] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const noteButton = useRef<HTMLButtonElement>(null)
  const editor = useRef<HTMLTextAreaElement>(null)
  const attachmentId = useRef(0)
  const restoreFocus = useRef(false)
  const submitting = useRef(false)
  const errorId = useId()
  const formId = useId()
  const locked = saving || disabled
  const canSave = Boolean(text.trim() || attachments.length)
  const expanded = open || canSave
  // The field has a fixed row count, so ordinary keystrokes don't change the layout.
  const layoutDependency = useMemo(() => ({ expanded, canSave, attachments, error, saving }),
    [expanded, canSave, attachments, error, saving])
  const fieldLabel = attachments.length ? 'Подпись к файлу' : 'Заметка'
  const placeholder = attachments.length > 1 ? 'Подпись ко всем файлам' : fieldLabel
  const uploadPosition = upload && upload.total > 1 ? `Файл ${upload.index} из ${upload.total} · ` : ''
  const uploadLabel = upload?.progress.phase === 'saving' ? 'Сохраняем на сервере…' : 'Отправляем…'
  const uploadPercent = upload?.progress.phase === 'sending' ? upload.progress.percent : null

  const attachFiles = useCallback((files: FileList | File[]) => {
    if (!files.length || locked || submitting.current) return
    const accepted: Attachment[] = []
    let rejected = ''
    for (const file of files) {
      if (!file.size) {
        rejected ||= 'Файл «' + file.name + '» пуст.'
      } else if (file.size > fileLimit) {
        rejected ||= `Файл «${file.name}» превышает ${fileLimitMiB} МиБ.`
      } else {
        accepted.push({ id: attachmentId.current++, file })
      }
    }
    setOpen(true)
    setError(rejected)
    if (accepted.length) setAttachments(current => [...current, ...accepted])
  }, [locked])

  async function pasteFromClipboard() {
    if (locked || pasting || submitting.current) return
    setPasting(true)
    setError('')
    try {
      const { text: pasted, files } = await readClipboard()
      if (pasted.trim()) setText(current => current ? current + '\n' + pasted : pasted)
      if (files.length) attachFiles(files)
      if (!pasted.trim() && !files.length) setError('В буфере нет текста или изображения.')
    } catch {
      setError('Вставьте содержимое через меню поля или сочетанием Ctrl+V / ⌘V.')
    } finally {
      setOpen(true)
      if (expanded) editor.current?.focus({ preventScroll: true })
      setPasting(false)
    }
  }

  const pasteButton = (
    <button type="button" disabled={locked || pasting} onClick={() => void pasteFromClipboard()}
      aria-label={clipboardLabel} title={clipboardLabel} aria-busy={pasting}
      className="grid size-11 shrink-0 place-items-center rounded-full bg-shared-selected text-shared-accent transition-colors enabled:hover:bg-shared-selected-hover disabled:opacity-60">
      <Clipboard className="size-4" aria-hidden="true" />
    </button>
  )

  const attachButton = (
    <button type="button" disabled={locked} onClick={() => fileInput.current?.click()}
      aria-label="Прикрепить файл" title="Прикрепить файл"
      className="grid size-11 shrink-0 place-items-center rounded-full bg-shared-field text-shared-accent transition-colors enabled:hover:bg-shared-hover disabled:opacity-60">
      <Paperclip className="size-4" aria-hidden="true" />
    </button>
  )

  useEffect(() => {
    let dragDepth = 0
    const containsFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files')

    function enter(event: DragEvent) {
      if (!containsFiles(event)) return
      event.preventDefault()
      if (locked || previewOpen) return
      dragDepth += 1
      setDragging(true)
    }
    function leave(event: DragEvent) {
      if (!containsFiles(event)) return
      dragDepth = Math.max(0, dragDepth - 1)
      if (!dragDepth) setDragging(false)
    }
    function over(event: DragEvent) {
      if (!containsFiles(event)) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = locked || previewOpen ? 'none' : 'copy'
    }
    function drop(event: DragEvent) {
      if (!event.dataTransfer?.files.length) return
      event.preventDefault()
      dragDepth = 0
      setDragging(false)
      if (!previewOpen) attachFiles(event.dataTransfer.files)
    }
    function paste(event: ClipboardEvent) {
      if (locked || previewOpen || !event.clipboardData?.files.length) return
      event.preventDefault()
      attachFiles(event.clipboardData.files)
    }
    function resetDrag() {
      dragDepth = 0
      setDragging(false)
    }

    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    window.addEventListener('paste', paste)
    window.addEventListener('blur', resetDrag)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
      window.removeEventListener('paste', paste)
      window.removeEventListener('blur', resetDrag)
    }
  }, [attachFiles, locked, previewOpen])

  useLayoutEffect(() => {
    const field = editor.current
    if (expanded && field) {
      const { top, bottom } = field.getBoundingClientRect()
      field.focus({ preventScroll: top >= 0 && bottom <= window.innerHeight })
    } else if (restoreFocus.current) {
      restoreFocus.current = false
      noteButton.current?.focus({ preventScroll: true })
    }
  }, [expanded])

  function closeComposer() {
    restoreFocus.current = true
    setError('')
    setOpen(false)
  }

  function removeAttachment(id: number) {
    setAttachments(current => current.filter(file => file.id !== id))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked || pasting || submitting.current || !canSave) return
    const draft = attachments.length ? text.trim() : text
    const limit = attachments.length ? captionLimit : noteLimit
    if ([...draft].length > limit) {
      setError(attachments.length ? 'Подпись не должна превышать 500 символов.' : 'Заметка не должна превышать 10 000 символов.')
      return
    }

    setError('')
    setUploadConfirmation('')
    submitting.current = true
    try {
      await onSave({ text: draft, attachments, onUploadProgress: setUpload, onUploaded: removeAttachment })
      if (attachments.length) setUploadConfirmation(attachments.length === 1 ? 'Файл загружен.' : 'Файлы загружены.')
      setText('')
      closeComposer()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось сохранить запись.')
    } finally {
      setUpload(null)
      submitting.current = false
    }
  }

  return (
    <motion.section layout layoutDependency={layoutDependency} transition={composerLayoutTransition}
      style={{ borderRadius: 30 }}
      className="mb-9 overflow-clip bg-shared-panel p-2.5 shadow-shared-panel ring-1 ring-shared-edge ring-inset md:p-3"
      aria-label="Добавить запись">
      <input ref={fileInput} type="file" hidden multiple onChange={event => {
        if (event.target.files) attachFiles(event.target.files)
        event.target.value = ''
      }} />

      {dragging && !locked && !previewOpen ? createPortal(
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 grid place-items-center bg-shared-bg/80 backdrop-blur-md">
          <span className="grid size-28 place-items-center rounded-full border-2 border-dashed border-shared-focus/70 bg-shared-panel text-shared-accent shadow-shared-float">
            <Paperclip className="size-9 motion-safe:animate-bounce" />
          </span>
        </div>,
        document.body,
      ) : null}

      {/* Position-only layout compensates for the surrounding card's scale. */}
      <motion.div layout="position" layoutDependency={layoutDependency} transition={composerLayoutTransition} className="relative">
        <div inert={expanded} className="workspace-composer-panel flex items-center gap-2">
            <button ref={noteButton} type="button" disabled={locked} onClick={() => setOpen(true)}
              aria-expanded={expanded} aria-controls={formId}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-full px-3.5 py-2 text-left text-[15.5px] font-medium text-shared-muted transition-colors enabled:hover:text-shared-ink">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-shared-field text-shared-ink">
                <Plus className="size-4" />
              </span>
              Заметка
            </button>
            {pasteButton}
            {attachButton}
        </div>
        <form id={formId} inert={!expanded} className="workspace-composer-panel p-1.5" onSubmit={submit} aria-busy={saving}>
            <textarea ref={editor} value={text} rows={3} maxLength={noteLimit * 2} readOnly={locked}
              aria-label={placeholder} aria-describedby={error ? errorId : undefined}
              placeholder={placeholder} onChange={event => {
                setText(event.target.value)
                setError('')
              }} onKeyDown={event => {
                if (!event.nativeEvent.isComposing && (event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }}
              className="w-full resize-y rounded-xl bg-transparent px-2 py-1 text-[16.5px] leading-relaxed placeholder:text-shared-muted" />

            {attachments.length ? (
              <ul className="mt-1 mb-2 flex flex-wrap gap-2 px-2" aria-label="Прикреплённые файлы">
                {attachments.map(({ id, file }) => {
                  const active = upload?.attachmentId === id
                  return (
                    <li key={id} className={'inline-flex max-w-full items-center gap-1 bg-shared-blue-chip pl-3 text-[12.5px] font-semibold text-shared-blue-chip-ink '
                      + (active ? 'w-full rounded-xl' : 'rounded-full')}>
                      <div className={active ? 'min-w-0 flex-1 py-2' : 'min-w-0 max-w-[180px]'}>
                        <span className="block truncate" title={file.name}>{file.name}</span>
                        {active ? (
                          <>
                            <span className="mt-0.5 block tabular-nums">
                              {uploadPosition}{uploadLabel}{uploadPercent !== null ? ` ${uploadPercent}%` : ''}
                            </span>
                            <progress className="mt-1.5 block h-1 w-full accent-shared-blue-chip-ink"
                              aria-label={'Отправка файла ' + file.name} max={100}
                              value={upload.progress.phase === 'saving' ? 100 : uploadPercent ?? undefined} />
                          </>
                        ) : null}
                      </div>
                      <button type="button" disabled={locked} onClick={() => { removeAttachment(id); setError('') }}
                        aria-label={'Убрать файл ' + file.name} className="grid size-9 shrink-0 place-items-center rounded-full enabled:hover:bg-current/10">
                        <X className="size-3.5" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            ) : null}

            {error ? <p id={errorId} className="px-2 pt-1 text-sm break-words text-shared-error" role="alert">{error}</p> : null}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-2">
                {attachButton}
                {pasteButton}
              </div>
              <div className="flex items-center gap-2">
                {!canSave ? (
                  <button type="button" disabled={locked} onClick={closeComposer} aria-label="Свернуть"
                    className="grid size-11 place-items-center rounded-full text-shared-muted enabled:hover:bg-shared-hover">
                    <X className="size-4" />
                  </button>
                ) : null}
                <button type="submit" disabled={!canSave || locked || pasting}
                  className="min-h-11 rounded-full bg-shared-action px-4 text-[13.5px] font-bold text-shared-on-action transition-colors enabled:hover:bg-shared-action-hover disabled:bg-shared-field disabled:text-shared-muted sm:px-5">
                  {saving ? 'Сохраняем…' : 'Сохранить'}
                </button>
              </div>
            </div>
        </form>
      </motion.div>
      <p className="sr-only" role="status">{upload ? uploadPosition + uploadLabel : uploadConfirmation}</p>
    </motion.section>
  )
}
