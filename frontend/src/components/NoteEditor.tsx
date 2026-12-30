import { useDeferredValue, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { Columns2, Trash2, WrapText } from 'lucide-react'
import { analyzeNote, formatDateCompact, type AnalyzedNote, type SharedNote } from '../types'
import { DocumentDialog, documentSize, documentToggle, documentTool } from './DocumentDialog'
import { CodePreview } from './HighlightedText'
import { NoteContentPreview } from './NoteContentPreview'

const actionClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-bold disabled:opacity-50'
const countFormat = new Intl.NumberFormat('ru-RU')
type View = 'preview' | 'source' | 'split'

function OpenNotePreview({ text, preview, wrap }: { text: string; preview: AnalyzedNote; wrap: boolean }) {
  if (preview.shape === 'markdown') return <NoteContentPreview preview={preview} layout="full" />
  if (preview.shape === 'code') return <>
    {preview.errorLine !== undefined ? <p className="border-b border-shared-edge px-4 py-2 text-sm text-shared-error">
      Ошибка {preview.language === 'jsonc' ? 'JSONC' : 'JSON'} в строке {preview.errorLine}
    </p> : null}
    <CodePreview text={preview.text} language={preview.language} wrap={wrap} />
  </>

  return <div className="mx-auto max-w-[70ch] space-y-3 p-4 sm:p-6">
    {preview.shape === 'color' ? <div aria-hidden="true" className="h-24 rounded-xl" style={{ backgroundColor: preview.hexColor }} /> : null}
    <p dir="auto" className="text-base leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
      {preview.shape === 'link' ? <a href={preview.url} target="_blank" rel="noreferrer" className="text-shared-accent underline underline-offset-3">{text}</a> : text}
    </p>
  </div>
}

export function NoteEditor({ note, noteLimit, onSave, onDelete, onClose }: {
  note: SharedNote
  noteLimit?: number
  onSave: (id: string, text: string) => Promise<unknown>
  onDelete: (id: string) => Promise<unknown>
  onClose: () => void
}) {
  const cancelButton = useRef<HTMLButtonElement>(null)
  const deleteButton = useRef<HTMLButtonElement>(null)
  const confirmationTrigger = useRef<HTMLElement>(null)
  const previewPane = useRef<HTMLElement>(null)
  const editor = useRef<HTMLTextAreaElement>(null)
  const gutter = useRef<HTMLDivElement>(null)
  const previewPosition = useRef({ top: 0, left: 0 })
  const sourcePosition = useRef({ top: 0, left: 0, start: 0, end: 0, direction: 'none' as HTMLTextAreaElement['selectionDirection'] })
  const focusEditor = useRef(false)
  const submitting = useRef(false)
  const titleId = useId()
  const errorId = useId()
  const countId = useId()
  const originalText = useMemo(() => note.text.replace(/\r\n?/g, '\n'), [note.text])
  const originalFormat = useMemo(() => analyzeNote(note.text), [note.text])
  const isCode = originalFormat.shape === 'code'
  const structuredSource = isCode || originalFormat.shape === 'markdown'
  const size = useMemo(() => documentSize(originalText, isCode ? 'code' : originalFormat.shape === 'markdown' ? 'markdown' : 'text'), [isCode, originalFormat, originalText])
  const [text, setText] = useState(originalText)
  const [view, setView] = useState<View>(structuredSource ? 'preview' : 'source')
  const [wrap, setWrap] = useState(false)
  const [confirmation, setConfirmation] = useState<'delete' | 'discard' | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const changed = text !== originalText
  const hasText = Boolean(text.trim())
  const lineEnding = note.text.match(/\r\n?|\n/)?.[0] ?? '\n'
  const source = useMemo(() => lineEnding === '\n' ? text : text.replaceAll('\n', lineEnding), [lineEnding, text])
  const count = useMemo(() => Array.from(source).length, [source])
  const showCount = noteLimit !== undefined && count >= Math.ceil(noteLimit * 0.9)
  const sourceLines = useMemo(() => isCode && view !== 'preview' ? text.split('\n', 4001) : [], [isCode, text, view])
  const lineCount = sourceLines.length
  const numbered = lineCount > 0 && lineCount <= 4000
  const lineNumbers = useMemo(() => numbered && !wrap ? Array.from({ length: lineCount }, (_, index) => index + 1).join('\n') : '', [lineCount, numbered, wrap])
  const previewText = useDeferredValue(view === 'split' ? text : originalText)
  const displayedText = view === 'split' ? previewText : text
  const preview = useMemo(() => {
    if (view === 'source' || confirmation) return null
    return displayedText === originalText ? originalFormat : analyzeNote(displayedText)
  }, [confirmation, displayedText, originalFormat, originalText, view])

  useLayoutEffect(() => {
    if (confirmation) {
      cancelButton.current?.focus({ preventScroll: true })
      return
    }
    previewPane.current?.scrollTo(previewPosition.current)
    if (editor.current) {
      const position = sourcePosition.current
      if (focusEditor.current) editor.current.focus({ preventScroll: true })
      editor.current.setSelectionRange(position.start, position.end, position.direction)
      editor.current.scrollTo(position)
    }
    focusEditor.current = false
    if (confirmationTrigger.current) {
      const previous = confirmationTrigger.current
      const trigger = previous.isConnected ? previous : previous instanceof HTMLTextAreaElement ? editor.current : deleteButton.current
      trigger?.focus({ preventScroll: true })
      confirmationTrigger.current = null
    }
  }, [confirmation, view])

  useLayoutEffect(() => {
    if (gutter.current && editor.current) gutter.current.style.transform = `translateY(${-editor.current.scrollTop}px)`
  }, [confirmation, numbered, view, wrap])

  function rememberPosition() {
    const panel = previewPane.current
    const field = editor.current
    if (panel) previewPosition.current = { top: panel.scrollTop, left: panel.scrollLeft }
    if (field) sourcePosition.current = {
      top: field.scrollTop, left: field.scrollLeft,
      start: field.selectionStart, end: field.selectionEnd, direction: field.selectionDirection,
    }
  }

  function selectView(next: View) {
    if (next === view) return
    rememberPosition()
    focusEditor.current = next !== 'preview'
    setView(next)
  }

  function confirm(next: typeof confirmation) {
    if (next) {
      rememberPosition()
      if (document.activeElement instanceof HTMLElement) confirmationTrigger.current = document.activeElement
    }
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
    if (!confirmation) {
      if (!changed || !hasText) return
      if (!noteLimit) {
        setError('Не удалось загрузить ограничения. Повторите попытку.')
        return
      }
      if (count > noteLimit) {
        setError(`Заметка не должна превышать ${countFormat.format(noteLimit)} символов.`)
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

  return <DocumentDialog titleId={titleId} size={size} wide={view === 'split'} compact={Boolean(confirmation)} busy={pending} onClose={requestClose}>
    {controls => <form onSubmit={submit} className={'flex min-h-0 flex-col gap-3 p-4 sm:gap-4 sm:p-6 ' + (confirmation ? '' : 'h-full')} aria-busy={pending}>
      <header className="flex shrink-0 items-center justify-between gap-3">
        <div className="min-w-0 pl-1">
          <h2 id={titleId} className="text-lg font-extrabold">{confirmation === 'delete' ? 'Удалить заметку?' : confirmation === 'discard' ? 'Закрыть без сохранения?' : 'Заметка'}</h2>
          {!confirmation ? <time dateTime={note.createdAt} className="mt-0.5 block font-mono text-xs text-shared-muted">{formatDateCompact(note.createdAt)}</time> : null}
        </div>
        {controls}
      </header>
      {confirmation ? (
        <p className="px-1 text-sm leading-relaxed text-shared-muted">
          {confirmation === 'delete' ? 'Заметка исчезнет из ленты на всех ваших устройствах.' : 'Изменения в этой заметке будут потеряны.'}
        </p>
      ) : <>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label="Режим заметки" className="inline-flex max-w-full flex-wrap gap-1 rounded-[22px] bg-shared-field p-1">
            <button type="button" aria-pressed={view === 'preview'} disabled={pending} onClick={() => selectView('preview')} className={documentToggle}>Просмотр</button>
            <button type="button" aria-pressed={view === 'source'} disabled={pending} onClick={() => selectView('source')} className={documentToggle}>Редактировать</button>
            {originalFormat.shape === 'markdown' || preview?.shape === 'markdown' || view === 'split' ? <button type="button" aria-pressed={view === 'split'} disabled={pending} title="Редактор и просмотр рядом"
              onClick={() => selectView('split')} className={documentToggle + ' hidden items-center gap-1.5 min-[900px]:inline-flex'}>
              <Columns2 className="size-4" aria-hidden="true" /> Рядом
            </button> : null}
          </div>
          {isCode || preview?.shape === 'code' ? <button type="button" aria-pressed={wrap} onClick={() => setWrap(value => !value)}
            title="Перенос строк" className={documentTool + ' max-sm:min-h-11 max-sm:w-11 max-sm:justify-center max-sm:bg-shared-field max-sm:px-0'}>
            <WrapText className="size-4" aria-hidden="true" /><span className="max-sm:sr-only">Перенос строк</span>
          </button> : null}
        </div>
        <div className={'grid min-h-0 min-w-0 flex-1 gap-3 ' + (view === 'split' ? 'document-split grid-rows-2' : 'grid-rows-1')}>
          {view !== 'preview' ? <div className="relative flex min-h-0 min-w-0 overflow-hidden rounded-2xl bg-shared-bg focus-within:ring-1 focus-within:ring-shared-focus/70"
            style={numbered ? { '--note-gutter-width': `${(String(lineCount).length + 3) * 8}px` } as CSSProperties : undefined}>
            {numbered ? <div aria-hidden="true" className="w-[var(--note-gutter-width)] shrink-0 overflow-hidden border-r border-shared-edge bg-shared-code font-mono text-xs leading-6 text-shared-muted select-none">
              {lineNumbers ? <div ref={gutter}><pre className="px-2.5 py-3 text-right sm:py-4">{lineNumbers}</pre></div> : null}
            </div> : null}
            {numbered && wrap ? <div aria-hidden="true" className="thin-scrollbar pointer-events-none absolute inset-0 overflow-hidden font-mono text-base leading-6 select-none [scrollbar-gutter:stable] [tab-size:4] sm:text-[14px]">
              <div ref={gutter} className="py-3 sm:py-4">
                {sourceLines.map((line, index) => <div key={index} className="grid min-h-6 grid-cols-[var(--note-gutter-width)_minmax(0,1fr)]">
                  <span className="px-2.5 text-right text-xs leading-6 text-shared-muted">{index + 1}</span>
                  <span className="px-3 whitespace-pre-wrap text-transparent [overflow-wrap:anywhere] sm:px-4">{line}</span>
                </div>)}
              </div>
            </div> : null}
            <textarea ref={editor} aria-label="Текст заметки" aria-describedby={error ? errorId : showCount ? countId : undefined}
              aria-invalid={noteLimit !== undefined && count > noteLimit || undefined} value={text} onChange={event => { setText(event.target.value); setError('') }}
              onScroll={event => { if (gutter.current) gutter.current.style.transform = `translateY(${-event.currentTarget.scrollTop}px)` }}
              onKeyDown={event => {
                if (!event.nativeEvent.isComposing && (event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }}
              readOnly={pending} maxLength={noteLimit ? Math.max(noteLimit * 2, originalText.length) : undefined} wrap={isCode && !wrap ? 'off' : 'soft'}
              autoCapitalize={structuredSource ? 'off' : undefined} autoCorrect={structuredSource ? 'off' : undefined}
              spellCheck={structuredSource ? false : undefined} dir={isCode ? 'ltr' : 'auto'}
              className={'thin-scrollbar relative block min-h-0 min-w-0 flex-1 resize-none overscroll-contain p-3 text-base leading-6 focus:outline-none sm:p-4'
                + (numbered && wrap ? ' [overflow-wrap:anywhere] [scrollbar-gutter:stable]' : '')
                + (structuredSource ? ' font-mono [tab-size:4] sm:text-[14px]' : '')} />
          </div> : null}
          {preview ? <section ref={previewPane} tabIndex={0} aria-label="Содержимое заметки"
            className="thin-scrollbar min-h-0 min-w-0 overflow-auto overscroll-contain rounded-2xl bg-shared-bg focus-visible:-outline-offset-2">
            <OpenNotePreview text={displayedText} preview={preview} wrap={wrap} />
          </section> : null}
        </div>
      </>}
      {error ? <p id={errorId} role="alert" className="shrink-0 px-1 text-sm text-shared-error">{error}</p> : null}
      <footer className={'flex shrink-0 flex-wrap items-center gap-2 ' + (confirmation ? 'justify-end' : 'justify-between sm:pr-2')}>
        {confirmation ? (
          <button ref={cancelButton} type="button" onClick={() => confirm(null)} disabled={pending} className={actionClass + ' bg-shared-field enabled:hover:bg-shared-hover'}>Отмена</button>
        ) : (
          <button ref={deleteButton} type="button" onClick={() => confirm('delete')} disabled={pending} className={actionClass + ' text-shared-error enabled:hover:bg-shared-danger-tint'}>
            <Trash2 className="size-4" aria-hidden="true" /> Удалить
          </button>
        )}
        <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
          {!confirmation && showCount ? <span id={countId} className={'font-mono text-xs ' + (noteLimit !== undefined && count > noteLimit ? 'text-shared-error' : 'text-shared-muted')}>
            {countFormat.format(count)} / {countFormat.format(noteLimit!)}
          </span> : null}
          {confirmation || view !== 'preview' || changed ? <button type="submit" disabled={pending || (!confirmation && (!changed || !hasText))}
            title={!confirmation ? 'Сохранить · Ctrl/⌘ + Enter' : undefined}
            className={actionClass + (confirmation === 'delete' ? ' bg-shared-danger text-white enabled:hover:bg-shared-danger-hover' : ' bg-shared-action text-shared-on-action enabled:hover:bg-shared-action-hover')}>
            {confirmation === 'delete' ? (pending ? 'Удаляем…' : 'Удалить') : confirmation === 'discard' ? 'Закрыть' : (pending ? 'Сохраняем…' : 'Сохранить')}
          </button> : null}
        </div>
      </footer>
    </form>}
  </DocumentDialog>
}
