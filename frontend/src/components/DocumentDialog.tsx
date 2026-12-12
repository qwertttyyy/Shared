import { Maximize2, Minimize2, X } from 'lucide-react'
import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { useModalDialog } from './useModalDialog'

export const documentControl = 'grid size-11 shrink-0 place-items-center rounded-full bg-shared-field text-shared-muted enabled:hover:bg-shared-hover hover:text-shared-ink disabled:opacity-50'
export const documentToggle = 'min-h-9 rounded-full px-3 text-[13px] font-bold text-shared-muted hover:text-shared-ink aria-pressed:bg-shared-panel aria-pressed:shadow-sm aria-pressed:text-shared-ink disabled:opacity-60 pointer-coarse:min-h-11 sm:px-4'
export const documentTool = 'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-shared-muted hover:bg-shared-hover hover:text-shared-ink aria-pressed:bg-shared-field aria-pressed:text-shared-ink pointer-coarse:min-h-11'

export type DocumentSize = { width: number; height: number; roomy: boolean }

export function documentSize(text: string, format: 'text' | 'markdown' | 'code', bytes = 0): DocumentSize {
  const sample = text.slice(0, 12_000)
  const lines = sample.split('\n')
  const wraps = lines.reduce((count, line) => count + Math.max(1, Math.ceil(line.length / 80)), 0)
  const longLine = format === 'code' && lines.some(line => line.length > 77)
  const roomy = wraps > 12 || text.length > 850 || bytes > 2048 || longLine
  if (!roomy) return { width: 580, height: wraps > 4 || format === 'markdown' ? 460 : 350, roomy }
  return { width: format === 'code' ? 1000 : 920, height: wraps > 24 || bytes > 2048 ? 850 : 650, roomy }
}

export function DocumentDialog({ titleId, size, wide = false, compact = false, busy = false, dismissOnBackdrop = false, onClose, children }: {
  titleId: string
  size: DocumentSize
  wide?: boolean
  compact?: boolean
  busy?: boolean
  dismissOnBackdrop?: boolean
  onClose: () => void
  children: (controls: ReactNode) => ReactNode
}) {
  const closeButton = useRef<HTMLButtonElement>(null)
  const dialog = useModalDialog(closeButton)
  const [expanded, setExpanded] = useState(false)
  const drag = useRef<{ id: number; x: number; y: number; bounds: DOMRect } | null>(null)
  const expandLabel = expanded ? 'Восстановить размер' : 'Развернуть'

  function startResize(event: PointerEvent<HTMLDivElement>) {
    const panel = dialog.current
    if (!panel || event.button !== 0 || !event.isPrimary) return
    event.preventDefault()
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, bounds: panel.getBoundingClientRect() }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function resize(event: PointerEvent<HTMLDivElement>) {
    const panel = dialog.current
    const start = drag.current
    if (!panel || !start || start.id !== event.pointerId) return
    panel.style.setProperty('--document-manual-width', `${Math.max(400, start.bounds.width + event.clientX - start.x)}px`)
    panel.style.setProperty('--document-manual-height', `${Math.max(310, start.bounds.height + event.clientY - start.y)}px`)
    panel.style.setProperty('--document-left', `${start.bounds.left}px`)
    panel.style.setProperty('--document-top', `${start.bounds.top}px`)
    panel.dataset.manualSize = ''
  }

  function endResize(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null
  }

  const controls = <div className="flex shrink-0 items-center gap-2">
    {!compact ? <button type="button" aria-label={expandLabel} title={expandLabel} onClick={() => setExpanded(value => !value)}
      className={'document-expand ' + documentControl}>
      {expanded ? <Minimize2 className="size-[18px]" aria-hidden="true" /> : <Maximize2 className="size-[18px]" aria-hidden="true" />}
    </button> : null}
    <button ref={closeButton} type="button" aria-label="Закрыть" title="Закрыть" onClick={onClose} disabled={busy} className={documentControl}>
      <X className="size-5" aria-hidden="true" />
    </button>
  </div>

  return <dialog ref={dialog} aria-labelledby={titleId}
    className="shared-modal document-dialog bg-shared-panel p-0 text-shared-ink shadow-shared-float ring-1 ring-shared-edge"
    style={{ '--document-width': `${size.width}px`, '--document-height': `${size.height}px` } as CSSProperties}
    data-roomy={size.roomy ? '' : undefined} data-wide={wide ? '' : undefined}
    data-expanded={expanded ? '' : undefined} data-compact={compact ? '' : undefined}
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => { if (dismissOnBackdrop && event.target === event.currentTarget) onClose() }}>
    {children(controls)}
    {!compact && !expanded && !wide ? <div aria-hidden="true" className="document-grip" onPointerDown={startResize}
      onPointerMove={resize} onPointerUp={endResize} onLostPointerCapture={endResize} /> : null}
  </dialog>
}
