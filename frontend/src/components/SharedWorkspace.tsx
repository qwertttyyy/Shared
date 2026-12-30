import { Suspense, useCallback, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { CircleCheck, Grid2X2, List, LogOut, Trash2 } from 'lucide-react'
import { AnimatePresence, domAnimation, LazyMotion, MotionConfig } from 'motion/react'
import type { AppConfig } from '../api'
import type { SharedFile, SharedItem, SharedNote } from '../types'
import { AppTitle } from './AppTitle'
import { DeleteSelectionDialog } from './DeleteSelectionDialog'
import { ImageLightbox } from './ImageLightbox'
import { NoteEditor } from './NoteEditor'
import { InstallAppButton } from './PwaControls'
import { TextFilePreview } from './TextFilePreview'
import { ThemeMenu } from './ThemeMenu'
import { WorkspaceCard } from './WorkspaceCard'
import { WorkspaceComposer, type SaveDraft } from './WorkspaceComposer'

type SharedWorkspaceProps = {
  limits?: AppConfig
  items: SharedItem[]
  online: boolean
  loading: boolean
  saving: boolean
  onSave: (draft: SaveDraft) => Promise<void>
  onUpdateNote: (id: string, text: string) => Promise<unknown>
  onDeleteNote: (id: string) => Promise<unknown>
  onDeleteItems: (ids: string[]) => Promise<void>
  onLogout: () => void
  loggingOut: boolean
  logoutError?: string
  children?: ReactNode
}

const desktopQuery = '(min-width: 48rem)'
const isDesktop = () => window.matchMedia(desktopQuery).matches

function subscribeToDesktop(onChange: () => void) {
  const query = window.matchMedia(desktopQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

const headerButton = 'inline-flex min-h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold ring-1 ring-shared-edge ring-inset transition-colors enabled:hover:text-shared-ink disabled:opacity-60 pointer-coarse:min-h-11'
const defaultHeaderButton = headerButton + ' bg-shared-panel text-shared-muted enabled:hover:bg-shared-hover'
const viewPreference = 'shared.entry-view'
const entryAnimationId = 'shared-entry-entrance'
const entryEase = 'cubic-bezier(.23, 1, .32, 1)'
const entryTimings = [
  { delay: 0, duration: 280, distance: 44 },
  { delay: 50, duration: 260, distance: 38 },
  { delay: 90, duration: 238, distance: 34 },
  { delay: 120, duration: 210, distance: 30 },
]

function prefersList() {
  try {
    return localStorage.getItem(viewPreference) === 'list'
  } catch {
    return false
  }
}

export default function SharedWorkspace({ limits, items, online, loading, saving, onSave, onUpdateNote, onDeleteNote, onDeleteItems, onLogout, loggingOut, logoutError, children }: SharedWorkspaceProps) {
  const [preview, setPreview] = useState<SharedFile | null>(null)
  const [selectedNote, setSelectedNote] = useState<SharedNote | null>(null)
  const [listView, setListView] = useState(prefersList)
  const [selection, setSelection] = useState<Map<string, SharedItem> | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const entriesHeading = useRef<HTMLHeadingElement>(null)
  const entrancePlayed = useRef(false)
  const desktop = useSyncExternalStore(subscribeToDesktop, isDesktop)

  const animateEntriesOnOpen = useCallback((feed: HTMLDivElement | null) => {
    if (!feed || loading || entrancePlayed.current) return
    entrancePlayed.current = true

    const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
    if (navigation?.type === 'back_forward') return
    // Let pull-to-refresh settle on touch devices without a second slide.
    if (navigation?.type === 'reload' && window.matchMedia('(pointer: coarse)').matches) return

    const cards = feed.querySelectorAll<HTMLElement>('[data-entry-index]')
    if (!cards.length) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      feed.animate([{ opacity: 0.88 }, { opacity: 1 }], { id: entryAnimationId, duration: 100, easing: entryEase })
      return
    }

    for (const card of cards) {
      const index = Number(card.dataset.entryIndex)
      if (index >= 8) continue
      const { delay, duration, distance } = entryTimings[Math.min(index, entryTimings.length - 1)]
      const timing = { id: entryAnimationId, duration, delay, fill: 'backwards' } as const
      card.animate([
        { opacity: 0.35, transform: `translateY(${distance}px)`, easing: entryEase },
        { opacity: 1, transform: 'translateY(-4px)', offset: 0.64, easing: entryEase },
        { opacity: 1, transform: 'translateY(0)' },
      ], timing)
      card.querySelector('[data-entry-surface]')?.animate([
        { transform: 'scaleY(0.82)', easing: entryEase },
        { transform: 'scaleY(1.055)', offset: 0.62, easing: entryEase },
        { transform: 'scaleY(0.99)', offset: 0.86, easing: entryEase },
        { transform: 'scaleY(1)' },
      ], timing)
    }
  }, [loading])

  function toggleView() {
    for (const animation of entriesHeading.current?.closest('section')?.getAnimations({ subtree: true }) ?? []) {
      if (animation.id === entryAnimationId) animation.cancel()
    }
    const next = !listView
    setListView(next)
    try {
      localStorage.setItem(viewPreference, next ? 'list' : 'tiles')
    } catch { /* The current view still works when storage is unavailable. */ }
  }

  const toggleSelectedItem = useCallback((item: SharedItem) => {
    setSelection(current => {
      if (!current) return current
      const next = new Map(current)
      if (next.has(item.id)) next.delete(item.id)
      else next.set(item.id, item)
      return next
    })
  }, [])

  function finishSelection() {
    setConfirmingDelete(false)
    setSelection(null)
    requestAnimationFrame(() => entriesHeading.current?.focus({ preventScroll: true }))
  }

  function renderCards(column?: 0 | 1) {
    return items.map((item, index) => (
      column === undefined || index % 2 === column
        ? <WorkspaceCard key={item.id} item={item} index={index} compact={listView} onOpenNote={setSelectedNote} onPreview={setPreview}
            selected={selection?.has(item.id) ?? false} onToggleSelection={selection ? toggleSelectedItem : undefined} />
        : null
    ))
  }

  return (
    <>
      <main className={'mx-auto min-h-svh w-full max-w-[900px] px-4 pt-6 md:px-8 md:pt-10 ' + (selection ? 'pb-28' : 'pb-16')}
        onKeyDown={event => {
          if (event.key === 'Escape' && selection && !event.defaultPrevented) finishSelection()
        }}>
        <header className="mb-7 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <AppTitle className="text-[21px]" />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <InstallAppButton className={defaultHeaderButton} />
            <ThemeMenu />
            <button type="button" disabled={loggingOut || saving} onClick={onLogout} className={defaultHeaderButton}>
              {loggingOut ? 'Выходим…' : 'Выйти'}
              <LogOut className="size-3.5" />
            </button>
          </div>
        </header>
        {!online ? (
          <p className="mb-3 text-sm text-shared-muted" role="status">
            Нет подключения к интернету. Синхронизация возобновится после подключения.
          </p>
        ) : null}
        {logoutError ? <p className="mb-3 text-sm text-shared-error" role="alert">{logoutError}</p> : null}
        <WorkspaceComposer limits={limits} onSave={onSave} saving={saving} disabled={loggingOut || !limits} previewOpen={Boolean(preview || selectedNote || confirmingDelete)} />

        <section aria-label="Записи" aria-busy={loading}>
          <div className="mb-3 flex items-center justify-between gap-2 px-1">
            <h2 ref={entriesHeading} tabIndex={-1} className="text-sm font-extrabold text-shared-ink">Записи</h2>
            <div className="flex items-center gap-2">
              <button type="button" disabled={!selection && !items.length}
                onClick={() => selection ? setSelection(null) : setSelection(new Map())}
                className={selection ? headerButton + ' bg-shared-selected text-shared-ink enabled:hover:bg-shared-selected-hover' : defaultHeaderButton}>
                {!selection ? <CircleCheck className="size-4" /> : null}
                {selection ? 'Отмена' : 'Выбрать'}
              </button>
              <button type="button" onClick={toggleView}
                aria-label={listView ? 'Показать плитки' : 'Показать список'}
                className={defaultHeaderButton}>
                {listView ? <Grid2X2 className="size-4" /> : <List className="size-4" />}
                {listView ? 'Плитки' : 'Список'}
              </button>
            </div>
          </div>
          <Suspense fallback={<p className="text-sm text-shared-muted" role="status">Загрузка…</p>}>
            {desktop && !listView ? (
              <div ref={animateEntriesOnOpen} className="grid grid-cols-2 items-start gap-4">
                <div className="flex min-w-0 flex-col gap-4">
                  {renderCards(0)}
                </div>
                <div className="flex min-w-0 flex-col gap-4 pt-7">
                  {renderCards(1)}
                </div>
              </div>
            ) : (
              <div ref={animateEntriesOnOpen} className={'flex min-w-0 flex-col ' + (listView ? 'gap-2' : 'gap-4')}>
                {renderCards()}
              </div>
            )}
          </Suspense>
          {children}
        </section>
        {selection ? (
          <div role="group" aria-label="Выбранные записи"
            className="workspace-bottom-bar fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-md items-center justify-between gap-2 rounded-[24px] bg-shared-panel p-2 pl-4 shadow-shared-float ring-1 ring-shared-edge">
            <span role="status" className="text-sm font-bold text-shared-ink">Выбрано {selection.size}</span>
            <button type="button" disabled={!selection.size || !online || loggingOut} onClick={() => setConfirmingDelete(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-shared-danger px-4 text-sm font-bold text-white enabled:hover:bg-shared-danger-hover disabled:bg-shared-field disabled:text-shared-muted">
              <Trash2 className="size-4" /> Удалить
            </button>
          </div>
        ) : null}
      </main>
      {confirmingDelete && selection ? (
        <DeleteSelectionDialog selection={selection} online={online} onDelete={onDeleteItems}
          onDismiss={() => setConfirmingDelete(false)} onDeleted={finishSelection} />
      ) : null}
      {selectedNote ? (
        <NoteEditor key={selectedNote.id} noteLimit={limits?.maxNoteChars} note={selectedNote} onSave={onUpdateNote} onDelete={onDeleteNote} onClose={() => setSelectedNote(null)} />
      ) : null}
      {preview?.textPreviewFormat ? (
        <TextFilePreview key={preview.id} item={preview} format={preview.textPreviewFormat} onClose={() => setPreview(null)} />
      ) : null}
      <LazyMotion features={domAnimation}>
        <MotionConfig reducedMotion="user">
          <AnimatePresence>
            {preview?.imageUrl ? (
              <ImageLightbox key={preview.id} item={preview} imageUrl={preview.imageUrl} onClose={() => setPreview(null)} />
            ) : null}
          </AnimatePresence>
        </MotionConfig>
      </LazyMotion>
    </>
  )
}
