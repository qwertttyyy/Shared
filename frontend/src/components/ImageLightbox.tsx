import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowDownToLine, X } from 'lucide-react'
import { m } from 'motion/react'
import type { SharedFile } from '../types'
import { useModalDialog } from './useModalDialog'

const controlClass = 'grid size-11 shrink-0 place-items-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/30 focus-visible:outline-white'

export function ImageLightbox({ item, imageUrl, onClose }: {
  item: SharedFile
  imageUrl: string
  onClose: () => void
}) {
  const closeButton = useRef<HTMLButtonElement>(null)
  const dialog = useModalDialog(closeButton)
  const viewport = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [actualSize, setActualSize] = useState(false)

  useLayoutEffect(() => {
    const panel = viewport.current
    if (!panel) return
    panel.scrollTo(actualSize ? { left: (panel.scrollWidth - panel.clientWidth) / 2, top: (panel.scrollHeight - panel.clientHeight) / 2 } : { left: 0, top: 0 })
  }, [actualSize])

  return (
    <m.dialog ref={dialog} aria-label={item.fileName}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
      onCancel={event => { event.preventDefault(); onClose() }}
      className="shared-modal image-lightbox glass-lightbox fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none flex-col overflow-hidden bg-black/85 text-white backdrop-blur-xl open:flex">
      <header className="flex shrink-0 items-center gap-2 bg-black/25 px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:gap-3 sm:px-6 sm:pb-3 sm:pt-3">
        <span title={item.fileName} className="min-w-0 flex-1 truncate text-sm font-extrabold sm:text-base">{item.fileName}</span>
        {loaded && !failed ? <button type="button" onClick={() => setActualSize(value => !value)}
          aria-label={actualSize ? 'Вписать изображение' : 'Открыть в масштабе 100%'}
          className="min-h-11 shrink-0 rounded-full bg-white/15 px-3 text-xs font-bold tabular-nums text-white transition-colors hover:bg-white/30 focus-visible:outline-white sm:px-4">
          {actualSize ? 'Вписать' : '100%'}
        </button> : null}
        <a href={item.downloadUrl} download={item.fileName} aria-label="Скачать" title="Скачать" className={controlClass}>
          <ArrowDownToLine className="size-[18px]" aria-hidden="true" />
        </a>
        <button ref={closeButton} type="button" onClick={onClose} aria-label="Закрыть" title="Закрыть" className={controlClass}>
          <X className="size-5" aria-hidden="true" />
        </button>
      </header>
      <div ref={viewport} tabIndex={actualSize ? 0 : undefined} aria-label={actualSize ? 'Изображение в натуральную величину' : undefined}
        onClick={event => { if (!actualSize && event.target === event.currentTarget) onClose() }}
        className={'thin-scrollbar flex min-h-0 min-w-0 flex-1 overscroll-contain focus-visible:-outline-offset-2 ' + (actualSize ? 'overflow-auto' : 'overflow-hidden p-4 pb-[max(1rem,env(safe-area-inset-bottom))]')}>
        {failed ? (
          <p className="m-auto rounded-2xl bg-shared-panel p-5 text-center text-sm text-shared-error" role="alert">Не удалось открыть изображение.</p>
        ) : (
          <m.img initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} src={imageUrl} alt={item.caption || item.fileName} decoding="async"
            onLoad={() => setLoaded(true)} onError={() => setFailed(true)}
            className={actualSize ? 'm-auto h-auto max-w-none shrink-0 self-start' : 'm-auto max-h-full max-w-full rounded-[20px] object-contain shadow-2xl'} />
        )}
      </div>
    </m.dialog>
  )
}
