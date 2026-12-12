import { useEffect, useRef, type ReactNode } from 'react'
import type { NotePreview } from '../notePreview'
import { HighlightedText } from './HighlightedText'
import { MarkdownContent } from './MarkdownContent'

const sourceClass = 'min-w-0 font-mono text-[12px] leading-5 whitespace-pre-wrap [overflow-wrap:anywhere] [tab-size:4] sm:text-[13px]'

export function NoteCardPreview({ children, truncated = false }: { children: ReactNode; truncated?: boolean }) {
  const previewRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const preview = previewRef.current
    const content = preview?.firstElementChild
    if (!preview || !content) return

    const updateFade = () => {
      preview.toggleAttribute('data-clipped', truncated || preview.scrollHeight > preview.clientHeight)
    }
    const observer = new ResizeObserver(updateFade)
    observer.observe(preview)
    observer.observe(content)
    updateFade()
    return () => observer.disconnect()
  }, [truncated])

  return <div ref={previewRef} className="note-card-preview max-h-52 min-w-0 overflow-hidden">
    <div className="flow-root min-w-0">{children}</div>
  </div>
}

export function NoteContentPreview({ preview, layout }: { preview: NotePreview; layout: 'compact' | 'card' | 'full' }) {
  const full = layout === 'full'
  const content = preview.shape === 'markdown' ? (
    <MarkdownContent inline={!full} text={preview.text} fallback={
      <p className={'whitespace-pre-wrap [overflow-wrap:anywhere]' + (full ? ' p-4 sm:p-6' : '')}>{preview.text}</p>
    } />
  ) : (
    <pre dir="ltr" className={sourceClass}><code><HighlightedText text={preview.text} language={preview.language} /></code></pre>
  )
  const rendered = layout === 'card'
    ? <NoteCardPreview>{content}</NoteCardPreview>
    : <div className={full ? 'min-w-0' : 'max-h-[4.5rem] min-w-0 overflow-hidden'}>{content}</div>

  if (preview.shape === 'markdown') return rendered
  return <div className={full ? 'min-w-0 p-4 sm:p-6' : 'min-w-0'}>
    {rendered}
    {preview.errorLine === undefined ? null : (
      <p className="mt-2 text-xs font-semibold text-shared-error">
        Ошибка {preview.language === 'jsonc' ? 'JSONC' : 'JSON'} в строке {preview.errorLine}
      </p>
    )}
  </div>
}
