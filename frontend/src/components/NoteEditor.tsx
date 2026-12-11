import { useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Trash2, X } from 'lucide-react'
import { analyzeNote, formatDateCompact, type AnalyzedNote, type SharedNote } from '../types'
import { NoteContentPreview } from './NoteContentPreview'
import { useModalDialog } from './useModalDialog'

const actionClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-bold disabled:opacity-50'
const viewButton = 'min-h-9 rounded-full px-3 text-[13px] font-bold text-shared-muted aria-pressed:bg-shared-panel aria-pressed:shadow-sm aria-pressed:text-shared-ink disabled:opacity-60 pointer-coarse:min-h-11 sm:px-4'

function OpenNotePreview({ text, preview }: { text: string; preview: AnalyzedNote }) {
  if (preview.shape === 'markdown' || preview.shape === 'code') return <NoteContentPreview preview={preview} layout="full" />

  return <div className="space-y-3 p-4 sm:p-6">
    {preview.shape === 'color' ? <div aria-hidden="true" className="h-24 rounded-xl" style={{ backgroundColor: preview.hexColor }} /> : null}
    <p dir="auto" className="text-base leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
      {preview.shape === 'link' ? <a href={preview.url} target="_blank" rel="noreferrer" className="text-shared-accent underline underline-offset-3">{text}</a> : text}
    </p>
  </div>
}

export function NoteEditor({ note, onSave, onDelete, onClose }: {
  note: SharedNote
  onSave: (id: string, text: string) => Promise<unknown>
  onDelete: (id: string) => Promise<unknown>
  onClose: () => void
}) {
  const closeButton = useRef<HTMLButtonElement>(null)
  const dialog = useModalDialog(closeButton)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const confirmationTrigger = useRef<HTMLElement>(null)
  const submitting = useRef(false)
  const titleId = useId()
  const errorId = useId()
  const originalText = useMemo(() => note.text.replace(/\r\n?/g, '\n'), [note.text])
  const originalFormat = useMemo(() => analyzeNote(note.text), [note.text])
  const structuredSource = originalFormat.shape === 'code' || originalFormat.shape === 'markdown'
  const [text, setText] = useState(originalText)
  const [view, setView] = useState<'preview' | 'source'>(() =>
    structuredSource ? 'preview' : 'source')
  const [confirmation, setConfirmation] = useState<'delete' | 'discard' | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const changed = text !== originalText
  const canSave = changed && Boolean(text.trim())
  const preview = useMemo(() => {
    if (view !== 'preview' || confirmation) return null
    return changed ? analyzeNote(text) : originalFormat
  }, [changed, confirmation, originalFormat, text, view])

  useLayoutEffect(() => {
    if (confirmation) {
      cancelButton.current?.focus({ preventScroll: true })
    } else if (confirmationTrigger.current) {
      const trigger = confirmationTrigger.current.isConnected ? confirmationTrigger.current : closeButton.current
      trigger?.focus({ preventScroll: true })
      confirmationTrigger.current = null
    }
  }, [confirmation])

  function confirm(next: typeof confirmation) {
    if (next && document.activeElement instanceof HTMLElement) confirmationTrigger.current = document.activeElement
    setConfirmation(next)
    setError('')
  }

  function requestClose() {
    if (submitting.current) return
    if (confirmation) confirm(null)
    else if (changed) confirm('discard')
    else onClose()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    if (confirmation === 'discard') {
      onClose()
      return
    }
    const lineEnding = note.text.match(/\r\n?|\n/)?.[0] ?? '\n'
    const source = lineEnding === '\n' ? text : text.replaceAll('\n', lineEnding)
    if (!confirmation) {
      if (!canSave) return
      if (Array.from(source).length > 10000) {
        setError('Заметка не должна превышать 10 000 символов.')
        return
      }
    }
    submitting.current = true
    setPending(true)
    setError('')
    try {
      if (confirmation === 'delete') await onDelete(note.id)
      else await onSave(note.id, source)
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Попробуйте ещё раз.')
    } finally {
      submitting.current = false
      setPending(false)
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby={titleId}
      className="shared-modal fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-[26px] bg-shared-panel p-0 text-shared-ink shadow-shared-float ring-1 ring-shared-edge"
      onCancel={event => { event.preventDefault(); requestClose() }}>
      <form onSubmit={submit} className="space-y-4 p-4 sm:p-6" aria-busy={pending}>
        <header className="flex items-start justify-between gap-3">
          <div className="pl-1 pt-1">
            <h2 id={titleId} className="text-lg font-extrabold">{confirmation === 'delete' ? 'Удалить заметку?' : confirmation === 'discard' ? 'Закрыть без сохранения?' : 'Заметка'}</h2>
            {!confirmation ? <time dateTime={note.createdAt} className="mt-0.5 block font-mono text-xs text-shared-muted">{formatDateCompact(note.createdAt)}</time> : null}
          </div>
          <button ref={closeButton} type="button" aria-label="Закрыть" onClick={requestClose} disabled={pending}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-shared-field text-shared-muted enabled:hover:bg-shared-hover">
            <X className="size-5" />
          </button>
        </header>
        {confirmation ? (
          <p className="px-1 text-sm leading-relaxed text-shared-muted">
            {confirmation === 'delete' ? 'Заметка исчезнет из ленты на всех ваших устройствах.' : 'Изменения в этой заметке будут потеряны.'}
          </p>
        ) : null}
        <div hidden={Boolean(confirmation)} className="space-y-3">
          <div role="group" aria-label="Режим заметки" className="inline-flex max-w-full flex-wrap gap-1 rounded-2xl bg-shared-field p-1">
            <button type="button" aria-pressed={view === 'preview'} disabled={pending} onClick={() => setView('preview')} className={viewButton}>Просмотр</button>
            <button type="button" aria-pressed={view === 'source'} disabled={pending} onClick={() => setView('source')} className={viewButton}>Редактировать</button>
          </div>
          {preview ? (
            <section tabIndex={0} aria-label="Содержимое заметки"
              className="thin-scrollbar max-h-[55dvh] min-w-0 overflow-auto overscroll-contain rounded-2xl bg-shared-bg focus-visible:-outline-offset-2">
              <OpenNotePreview text={text} preview={preview} />
            </section>
          ) : null}
          <textarea hidden={view !== 'source'} aria-label="Текст заметки" aria-describedby={error ? errorId : undefined}
            value={text} onChange={event => { setText(event.target.value); setError('') }}
            onKeyDown={event => {
              if (!event.nativeEvent.isComposing && (event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }
            }}
            readOnly={pending} maxLength={20000}
            autoCapitalize={structuredSource ? 'off' : undefined} autoCorrect={structuredSource ? 'off' : undefined}
            spellCheck={structuredSource ? false : undefined}
            className={'thin-scrollbar block min-h-32 max-h-[50dvh] w-full resize-y overscroll-contain rounded-2xl bg-shared-bg p-3 text-base leading-relaxed sm:p-4'
              + (originalFormat.shape === 'code' ? ' font-mono [tab-size:4]' : '')} rows={7} />
        </div>
        {error ? <p id={errorId} role="alert" className="px-1 text-sm text-shared-error">{error}</p> : null}
        <footer className={'flex flex-wrap items-center gap-2 ' + (confirmation ? 'justify-end' : 'justify-between')}>
          {confirmation ? (
            <button ref={cancelButton} type="button" onClick={() => confirm(null)} disabled={pending} className={actionClass + ' bg-shared-field enabled:hover:bg-shared-hover'}>
              Отмена
            </button>
          ) : (
            <button type="button" onClick={() => confirm('delete')} disabled={pending} className={actionClass + ' text-shared-error enabled:hover:bg-shared-danger-tint'}>
              <Trash2 className="size-4" /> Удалить
            </button>
          )}
          {confirmation || view === 'source' || changed ? (
            <button type="submit" disabled={pending || (!confirmation && !canSave)}
              className={actionClass + (confirmation === 'delete' ? ' bg-shared-danger text-white enabled:hover:bg-shared-danger-hover' : ' bg-shared-action text-shared-on-action enabled:hover:bg-shared-action-hover')}>
              {confirmation === 'delete' ? (pending ? 'Удаляем…' : 'Удалить') : confirmation === 'discard' ? 'Закрыть' : (pending ? 'Сохраняем…' : 'Сохранить')}
            </button>
          ) : null}
        </footer>
      </form>
    </dialog>
  )
}
