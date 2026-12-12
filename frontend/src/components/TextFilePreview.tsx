import { ArrowDownToLine, ChevronLeft, ChevronRight, WrapText } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ApiError, api } from '../api'
import type { TextPreviewFormat } from '../textPreviewFormats'
import { formatFileSize, type SharedFile } from '../types'
import { DocumentDialog, documentControl, documentSize, documentToggle, documentTool } from './DocumentDialog'
import { CodePreview } from './HighlightedText'
import { MarkdownContent } from './MarkdownContent'

const fullPreviewLimit = 512 * 1024
const statusClass = 'px-5 py-5 text-sm text-shared-muted sm:px-7 sm:py-7'
const statusAction = 'inline-flex min-h-11 items-center gap-2 rounded-full bg-shared-field px-4 font-bold text-shared-ink hover:bg-shared-hover'

function PlainText({ text }: { text: string }) {
  return <pre dir="auto" className="p-4 font-mono text-[13px] leading-6 whitespace-pre-wrap [overflow-wrap:anywhere] sm:p-6">{text}</pre>
}

export function TextFilePreview({ item, format, onClose }: {
  item: SharedFile
  format: TextPreviewFormat
  onClose: () => void
}) {
  const titleId = useId()
  const pane = useRef<HTMLElement>(null)
  const positions = useRef({ source: { top: 0, left: 0 }, preview: { top: 0, left: 0 } })
  const [offsets, setOffsets] = useState<number[]>([])
  const offset = offsets.at(-1)
  const tooLarge = (item.fileSize ?? 0) > fullPreviewLimit
  const preview = useQuery({
    queryKey: ['text-preview', item.id, offset],
    queryFn: ({ signal }) => api.textPreview(item.id, signal, offset),
    enabled: !tooLarge || offset !== undefined,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const data = preview.data
  const text = data?.text ?? ''
  const nextOffset = data?.nextOffset
  const markdown = format === 'markdown'
  const isCode = format !== 'text' && !markdown
  const heavyMarkdown = markdown && (text.length > 96_000 || text.split('\n', 2501).length > 2500)
  const [mode, setMode] = useState<'preview' | 'source'>()
  const [wrap, setWrap] = useState(false)
  const activeMode = mode ?? (heavyMarkdown ? 'source' : 'preview')
  const size = useMemo(() => documentSize(text, isCode ? 'code' : format === 'markdown' ? 'markdown' : 'text', item.fileSize), [format, isCode, item.fileSize, text])
  const fileSize = formatFileSize(item.fileSize)
  const status = preview.error instanceof ApiError ? preview.error.status : undefined
  const offerChunks = offset === undefined && (tooLarge || status === 413)

  useLayoutEffect(() => {
    if (data) pane.current?.scrollTo(offset === undefined ? positions.current[activeMode] : { top: 0, left: 0 })
  }, [activeMode, data, offset])

  function selectMode(next: typeof activeMode) {
    if (pane.current) positions.current[activeMode] = { top: pane.current.scrollTop, left: pane.current.scrollLeft }
    setMode(next)
  }

  let content
  if (offerChunks) content = <div className={statusClass}>
    <p className="font-bold text-shared-ink">Файл слишком большой для полного предпросмотра.</p>
    <p className="mt-1">Файлы больше 512 КиБ можно читать по частям или скачать целиком.</p>
    <div className="mt-4 flex flex-wrap gap-2">
      <button type="button" className={statusAction} onClick={() => setOffsets([0])}>Открыть по частям</button>
      <a href={item.downloadUrl} download={item.fileName} className={statusAction}><ArrowDownToLine className="size-4" aria-hidden="true" /> Скачать файл</a>
    </div>
  </div>
  else if (!data && preview.isError) content = <div className={statusClass}>
    <p role="alert" className="text-shared-error">{preview.error.message}</p>
    {status === 415 ? <a href={item.downloadUrl} download={item.fileName} className={'mt-2 ' + statusAction}>Скачать файл</a>
      : <button type="button" onClick={() => void preview.refetch()} className={'mt-2 ' + statusAction}>Повторить</button>}
  </div>
  else if (!data) content = <p role="status" className={statusClass}>{offset === undefined ? 'Открываем файл…' : 'Открываем фрагмент…'}</p>
  else if (!text) content = <p className={statusClass}>Файл пуст.</p>
  else if (offset !== undefined) content = <PlainText text={text} />
  else if (markdown && activeMode === 'preview') content = <MarkdownContent text={text} fallback={<PlainText text={text} />} />
  else if (isCode) content = <CodePreview text={text} language={format} wrap={wrap} />
  else content = <PlainText text={text} />

  return <DocumentDialog titleId={titleId} size={size} dismissOnBackdrop onClose={onClose}>
    {controls => <div className="flex h-full min-h-0 flex-col gap-3 p-4 sm:gap-4 sm:p-6">
      <header className="flex shrink-0 items-center justify-between gap-2 sm:gap-3">
        <div className="min-w-0 flex-1 pl-1">
          <h2 id={titleId} title={item.fileName} className="truncate text-base font-extrabold tracking-tight sm:text-lg">{item.fileName}</h2>
          {fileSize ? <p className="mt-0.5 font-mono text-xs text-shared-muted">{fileSize}</p> : null}
        </div>
        <a href={item.downloadUrl} download={item.fileName} aria-label="Скачать" title="Скачать" className={documentControl + ' hover:bg-shared-hover'}>
          <ArrowDownToLine className="size-[18px]" aria-hidden="true" />
        </a>
        {controls}
      </header>
      {data && offset === undefined && markdown ? <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div aria-label="Вид Markdown" role="group" className="inline-flex gap-1 rounded-full bg-shared-field p-1">
          <button type="button" aria-pressed={activeMode === 'preview'} className={documentToggle} onClick={() => selectMode('preview')}>Просмотр</button>
          <button type="button" aria-pressed={activeMode === 'source'} className={documentToggle} onClick={() => selectMode('source')}>Исходник</button>
        </div>
        {heavyMarkdown && mode === undefined ? <p className="text-xs text-shared-muted">Для большого Markdown сначала открыт исходник.</p> : null}
      </div> : null}
      {data && offset === undefined && isCode ? <div className="flex shrink-0 justify-end">
        <button type="button" aria-pressed={wrap} onClick={() => setWrap(value => !value)} className={documentTool}><WrapText className="size-4" aria-hidden="true" /> Перенос строк</button>
      </div> : null}
      <section ref={pane} tabIndex={0} aria-label="Содержимое файла"
        className="thin-scrollbar min-h-0 flex-1 overflow-auto overscroll-contain rounded-2xl bg-shared-bg focus-visible:-outline-offset-2">{content}</section>
      {offset !== undefined ? <nav aria-label="Фрагменты файла" className="flex shrink-0 flex-wrap items-center justify-between gap-2 sm:pr-2">
        <button type="button" onClick={() => setOffsets(value => value.slice(0, -1))} disabled={offsets.length <= 1}
          className={documentTool + ' disabled:opacity-40'}><ChevronLeft className="size-4" aria-hidden="true" /> Назад</button>
        <span className="text-xs font-semibold text-shared-muted" role="status">Фрагмент {offsets.length}</span>
        <button type="button" onClick={() => { if (nextOffset !== undefined) setOffsets(value => [...value, nextOffset]) }} disabled={nextOffset === undefined}
          className={documentTool + ' disabled:opacity-40'}>Далее <ChevronRight className="size-4" aria-hidden="true" /></button>
      </nav> : null}
    </div>}
  </DocumentDialog>
}
