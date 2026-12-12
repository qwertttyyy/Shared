import { memo, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ArrowDownToLine, ArrowUpRight, Check, Copy, FileText, Maximize2, RotateCw } from 'lucide-react'
import { analyzeNote, formatDateCompact, formatFileSize, type SharedFile, type SharedItem, type SharedNote } from '../types'
import { NoteCardPreview, NoteContentPreview } from './NoteContentPreview'

const palettes = [
  { bg: 'bg-shared-amber', ink: 'text-shared-amber-ink', muted: 'text-shared-amber-muted' },
  { bg: 'bg-shared-rose', ink: 'text-shared-rose-ink', muted: 'text-shared-rose-muted' },
  { bg: 'bg-shared-lilac', ink: 'text-shared-lilac-ink', muted: 'text-shared-lilac-muted' },
] as const
const roundAction = 'grid size-9 shrink-0 place-items-center rounded-full transition-colors pointer-coarse:size-11'
const tonalSurface = ' ring-1 ring-current/12 ring-inset'
const panelBorder = ' ring-1 ring-shared-edge ring-inset'
const panelSurface = 'bg-shared-panel' + panelBorder
const tonalAction = 'bg-current/10 hover:bg-current/18'
const neutralAction = 'bg-shared-field text-shared-ink hover:bg-shared-hover'
const primaryAction = 'bg-shared-action text-shared-on-action hover:bg-shared-action-hover'
const listCard = 'flex min-w-0 items-center gap-2 rounded-2xl px-3 py-2.5 sm:gap-3 sm:px-4'
const listSelectionPadding = ' pr-14 sm:pr-14'
const glassBar = 'workspace-card-glass absolute inset-x-3 bottom-3 flex min-h-14 items-center gap-1.5 rounded-[22px] border py-[5px] pr-1.5 pl-3.5'

function CardSurface({ className = panelSurface }: { className?: string }) {
  return <span data-entry-surface aria-hidden="true" className={'pointer-events-none absolute inset-0 -z-10 origin-bottom rounded-[inherit] ' + className} />
}

function CardDate({ value, className }: { value: string; className: string }) {
  return <time dateTime={value} className={'font-mono text-[11px] ' + className}>{formatDateCompact(value)}</time>
}

function NoteCard({ item, index, compact, onOpen, selection }: {
  item: SharedNote; index: number; compact: boolean; onOpen: (item: SharedNote) => void; selection?: ReactNode
}) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')
  const info = useMemo(() => analyzeNote(item.text), [item.text])
  const richPreview = info.shape === 'markdown' || info.shape === 'code'
  const compactNote = Array.from(item.text.split('\n', 5).slice(0, 4).join('\n')).slice(0, 280).join('')
  const truncated = compactNote.length < item.text.length
  const text = truncated ? compactNote + '…' : item.text
  const palette = palettes[index % palettes.length]

  useEffect(() => {
    if (copyState === 'idle') return
    const timer = setTimeout(() => setCopyState('idle'), 1600)
    return () => clearTimeout(timer)
  }, [copyState])

  async function copy() {
    try {
      await navigator.clipboard.writeText(item.text)
      setCopyState('copied')
    } catch {
      setCopyState('error')
    }
  }

  const copyButton = (action: string) => (
    <button type="button" onClick={() => void copy()} aria-label="Копировать заметку"
      className={roundAction + ' ' + (copyState === 'copied' ? primaryAction : action)}>
      {copyState === 'copied' ? <Check className="size-4" /> : <Copy className="size-4" />}
    </button>
  )
  const linkAction = info.shape === 'link' ? (
    <a href={info.url} target="_blank" rel="noopener noreferrer" aria-label="Открыть ссылку"
      className={roundAction + ' ' + (compact ? 'text-shared-accent hover:bg-shared-hover' : tonalAction)}>
      <ArrowUpRight className="size-4" />
    </a>
  ) : null
  const noteActions = (action: string) => (
    <div className={'flex shrink-0 items-center gap-1 ' + (selection ? 'invisible' : '')}>
      {linkAction}
      <button type="button" aria-label="Открыть заметку" title="Открыть заметку" onClick={() => onOpen(item)}
        className={roundAction + ' ' + (compact ? 'hover:bg-current/10' : tonalAction)}>
        <Maximize2 className="size-3.5" />
      </button>
      {copyButton(action)}
    </div>
  )
  const copyFeedback = <>
    <span className="sr-only" role="status">{copyState === 'copied' ? 'Заметка скопирована' : ''}</span>
    {copyState === 'error' ? <p className="text-sm text-shared-error" role="alert">Не удалось скопировать текст.</p> : null}
  </>

  let decoration = 'pt-6'
  let surface = panelSurface
  let dateTone = 'text-shared-muted'
  let content: ReactNode
  if (compact) {
    decoration = listCard + (selection ? listSelectionPadding : '')
    content = <>
      <div className="min-w-0 flex-1">
        {richPreview ? <NoteContentPreview preview={info} layout="compact" /> : (
          <p className="line-clamp-2 text-sm leading-snug font-bold whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</p>
        )}
        <CardDate value={item.createdAt} className="mt-1 block text-shared-muted" />
        {copyFeedback}
      </div>
      {selection ? null : noteActions(neutralAction)}
    </>
  } else if (info.shape === 'link') {
    decoration = 'pt-6 text-shared-jade-ink'
    surface = 'bg-shared-jade' + tonalSurface
    dateTone = 'text-shared-jade-muted'
    content = <>
      <span className={'block w-fit rounded-full bg-current/9 px-3 py-1 font-mono text-[11.5px] font-bold [overflow-wrap:anywhere] ' + (selection ? 'max-w-[calc(100%-2rem)]' : 'max-w-full')}>
        {info.domain}
      </span>
      <div className="mt-5">
        <NoteCardPreview truncated={truncated}>
          <p className="text-[18px] leading-snug font-extrabold [overflow-wrap:anywhere]">
            {truncated ? text : info.path || info.url}
          </p>
        </NoteCardPreview>
      </div>
    </>
  } else if (info.shape === 'color') {
    content = <>
      <div className="mb-4 h-28 rounded-[22px] ring-1 ring-shared-ink/12 ring-inset" style={{ backgroundColor: info.hexColor }} />
      <p className="text-[15.5px] font-bold [overflow-wrap:anywhere]">{item.text}</p>
    </>
  } else if (richPreview) {
    surface = (info.shape === 'markdown' ? 'bg-shared-panel' : 'bg-shared-code') + panelBorder
    content = <div className={selection ? 'pr-8' : undefined}><NoteContentPreview preview={info} layout="card" /></div>
  } else {
    decoration = 'pt-[52px] ' + palette.ink
    surface = palette.bg + tonalSurface
    dateTone = palette.muted
    const paragraph = (
      <p className={'mt-2 tracking-[-0.02em] whitespace-pre-wrap [overflow-wrap:anywhere] ' + (
        info.shape === 'short' ? 'text-[22px] leading-[1.22] font-extrabold' : 'text-[16px] leading-relaxed font-semibold'
      )}>{text}</p>
    )
    content = info.shape === 'long' ? <NoteCardPreview truncated={truncated}>{paragraph}</NoteCardPreview> : paragraph
  }

  return (
    <article data-entry-index={index}
      className={'group relative isolate min-w-0 cursor-pointer ' + (compact ? '' : 'rounded-[30px] px-6 pb-6 ') + decoration}
      onClick={event => {
        if (selection) return
        if (event.target instanceof Element && event.target.closest('button, a')) return
        if (window.getSelection()?.toString()) return
        void copy()
      }}>
      <CardSurface className={surface} />
      {content}
      {!compact ? <>
        <footer className="mt-5 flex items-center justify-between gap-2">
          <CardDate value={item.createdAt} className={dateTone} />
          {noteActions(tonalAction)}
        </footer>
        {copyFeedback}
      </> : null}
      {selection}
    </article>
  )
}

function FileCard({ item, index, compact, onPreview, selection }: {
  item: SharedFile; index: number; compact: boolean; onPreview: (item: SharedFile) => void; selection?: ReactNode
}) {
  const [failedImageUrl, setFailedImageUrl] = useState<string>()
  const size = formatFileSize(item.fileSize)
  const downloadLabel = 'Скачать ' + item.fileName
  const previewLabel = 'Открыть ' + item.fileName

  const imageFailed = Boolean(item.imageUrl && failedImageUrl === item.imageUrl)
  const canPreview = Boolean(item.textPreviewFormat || (item.imageUrl && !imageFailed))
  const previewName = (className: string) => canPreview && !selection ? (
    <button type="button" title={item.fileName} aria-label={previewLabel} onClick={() => onPreview(item)}
      className={className + ' cursor-zoom-in! hover:underline underline-offset-4'}>{item.fileName}</button>
  ) : <p title={item.fileName} className={className}>{item.fileName}</p>

  if (compact) {
    return (
      <article data-entry-index={index} className={'relative isolate ' + listCard + (selection ? listSelectionPadding : '')}>
        <CardSurface />
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-shared-blue-chip text-shared-blue-chip-ink">
          <FileText className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          {previewName('block max-w-full truncate text-left text-sm font-bold pointer-coarse:min-h-11')}
          {item.caption ? <p className="truncate text-xs text-shared-muted">{item.caption}</p> : null}
          <p className="mt-1 flex flex-wrap gap-x-3 font-mono text-[11px] text-shared-muted">
            {size ? <span>{size}</span> : null}
            <time dateTime={item.createdAt}>{formatDateCompact(item.createdAt)}</time>
          </p>
        </div>
        {!selection ? (
          <a href={item.downloadUrl} download={item.fileName} aria-label={downloadLabel} title={downloadLabel}
            className={(canPreview ? roundAction : 'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold pointer-coarse:min-h-11') + ' bg-shared-blue-chip text-shared-blue-chip-ink hover:bg-shared-hover'}>
            <ArrowDownToLine className="size-4" aria-hidden="true" />{canPreview ? null : <span>Скачать</span>}
          </a>
        ) : null}
        {selection}
      </article>
    )
  }

  if (item.imageUrl && !imageFailed) {
    return (
      <article data-entry-index={index} className="group relative isolate rounded-[30px]">
        <CardSurface />
        <div className={'relative overflow-hidden ' + (item.caption ? 'rounded-t-[inherit]' : 'rounded-[inherit]')}>
          <button type="button" aria-label={previewLabel} onClick={() => onPreview(item)} inert={Boolean(selection)}
            className="relative block h-60 w-full cursor-zoom-in! overflow-hidden text-left focus-visible:-outline-offset-4">
            <img src={item.imageUrl} alt="" loading="lazy" decoding="async" onError={() => setFailedImageUrl(item.imageUrl)}
              className={'size-full object-cover ' + (selection ? '' : 'motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.02]')} />
            <span className="workspace-photo-shade pointer-events-none absolute inset-0" aria-hidden="true" />
            <span className={glassBar}>
              <span className="min-w-0 flex-1">
                <span title={item.fileName} className="block truncate text-[14px] font-bold">{item.fileName}</span>
                {size ? <span className="block font-mono text-[11px] opacity-90">{size}</span> : null}
              </span>
              {!selection ? <>
                <span className={roundAction + ' ' + tonalAction} aria-hidden="true"><Maximize2 className="size-3.5" /></span>
                <span className="size-9 shrink-0 pointer-coarse:size-11" aria-hidden="true" />
              </> : null}
            </span>
          </button>
          {!selection ? <a href={item.downloadUrl} download={item.fileName} aria-label={downloadLabel} title={downloadLabel}
            className={'absolute right-[19px] bottom-[22px] pointer-coarse:bottom-[18px] ' + roundAction + ' ' + primaryAction}>
            <ArrowDownToLine className="size-4" aria-hidden="true" />
          </a> : null}
        </div>
        {item.caption ? <p className="px-5 py-3 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{item.caption}</p> : null}
        {selection}
      </article>
    )
  }

  return (
    <article data-entry-index={index} className="group relative isolate rounded-[30px] text-shared-blue-ink">
      <CardSurface className={'bg-shared-blue' + tonalSurface} />
      <div className="relative overflow-hidden rounded-[inherit] p-6">
        <span aria-hidden="true" className="pointer-events-none absolute -right-3 -bottom-5 font-display text-[68px] leading-none font-bold tracking-tighter text-current/8 uppercase select-none">
          {item.fileExt}
        </span>
        <div className="relative flex min-h-10 items-center justify-between gap-2 pointer-coarse:min-h-11">
          {size ? <span className="rounded-full bg-current/9 px-3 py-1 font-mono text-[11.5px] font-bold">{size}</span> : null}
          {!selection ? <a href={item.downloadUrl} download={item.fileName} aria-label={downloadLabel} title={downloadLabel}
            className={'ml-auto inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full px-3 text-xs font-bold pointer-coarse:min-h-11 ' + primaryAction}>
            <ArrowDownToLine className="size-4" aria-hidden="true" /> Скачать
          </a> : null}
        </div>
        {previewName('relative my-5 block max-w-full text-left text-[21px] font-extrabold tracking-[-0.02em] [overflow-wrap:anywhere] pointer-coarse:min-h-11')}
        {item.caption ? <p className="relative -mt-3 mb-4 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{item.caption}</p> : null}
        <div className="relative flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1">
          <CardDate value={item.createdAt} className="text-shared-blue-muted" />
          {imageFailed && !selection ? <button type="button" onClick={() => setFailedImageUrl(undefined)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-current/9 px-2.5 text-xs font-bold hover:bg-current/16 pointer-coarse:min-h-11">
            <RotateCw className="size-3.5" aria-hidden="true" /> Повторить просмотр
          </button> : null}
        </div>
      </div>
      {selection}
    </article>
  )
}

export const WorkspaceCard = memo(function WorkspaceCard({ item, index, compact, onOpenNote, onPreview, selected, onToggleSelection }: {
  item: SharedItem
  index: number
  compact: boolean
  onOpenNote: (item: SharedNote) => void
  onPreview: (item: SharedFile) => void
  selected: boolean
  onToggleSelection?: (item: SharedItem) => void
}) {
  const selection = onToggleSelection ? (
    <label className={'absolute inset-0 z-10 cursor-pointer rounded-[inherit] ' + (selected ? 'ring-[3px] ring-shared-focus ring-inset' : '')}>
      <input type="checkbox" checked={selected} onChange={() => onToggleSelection(item)} className="peer sr-only"
        aria-label={item.kind === 'file' ? item.fileName : 'Заметка «' + item.text.trim().slice(0, 80) + '»'} />
      <span aria-hidden="true" className={'absolute grid size-7 place-items-center rounded-full border shadow-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-shared-focus '
        + (compact ? 'top-1/2 right-4 -translate-y-1/2 ' : 'top-4 right-4 ')
        + (selected ? 'border-shared-focus bg-shared-action text-shared-on-action' : 'border-shared-check bg-shared-panel')}>
        {selected ? <Check className="size-4" strokeWidth={2.5} /> : null}
      </span>
    </label>
  ) : null
  return item.kind === 'note'
    ? <NoteCard item={item} index={index} compact={compact} onOpen={onOpenNote} selection={selection} />
    : <FileCard item={item} index={index} compact={compact} onPreview={onPreview} selection={selection} />
})
