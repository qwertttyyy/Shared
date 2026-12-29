import { useEffect, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, api, type ItemsPage } from './api'
import SharedWorkspace from './components/SharedWorkspace'
import type { SaveDraft } from './components/WorkspaceComposer'
import { toSharedItem, type SharedItem } from './types'

type DashboardProps = {
  userId: string
  online: boolean
  onLogout: () => void
  loggingOut: boolean
  logoutError?: string
}

function useRealtime(userId: string, online: boolean) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!online) return

    let disposed = false
    let socket: WebSocket | undefined
    let reconnect: ReturnType<typeof setTimeout> | undefined
    let attempt = 0

    function refresh() {
      void queryClient.invalidateQueries({ queryKey: ['items', userId] })
    }

    function connect() {
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      const connection = new WebSocket(`${protocol}//${location.host}/api/ws`)
      socket = connection
      connection.onopen = () => {
        if (disposed) return
        attempt = 0
        refresh()
      }
      connection.onmessage = event => {
        if (disposed) return
        try {
          const message = JSON.parse(event.data as string) as { type?: string }
          if (message.type === 'item.created' || message.type === 'item.updated' || message.type === 'item.deleted') refresh()
        } catch { /* Ignore malformed notifications. */ }
      }
      connection.onclose = () => {
        if (disposed) return
        attempt = Math.min(attempt + 1, 5)
        reconnect = setTimeout(connect, Math.min(1000 * 2 ** attempt, 12000))
      }
      connection.onerror = () => connection.close()
    }

    function refreshOnVisible() {
      if (!document.hidden) refresh()
    }

    document.addEventListener('visibilitychange', refreshOnVisible)
    connect()
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', refreshOnVisible)
      clearTimeout(reconnect)
      socket?.close()
    }
  }, [online, queryClient, userId])
}

const pageButton = 'min-h-11 rounded-full bg-shared-panel px-4 font-semibold text-shared-ink ring-1 ring-shared-edge ring-inset enabled:hover:bg-shared-hover disabled:opacity-45'
const selectPage = (data: ItemsPage) => ({ ...data, items: data.items.map(toSharedItem) })
const emptyItems: SharedItem[] = []

export function Dashboard({ userId, online, onLogout, loggingOut, logoutError }: DashboardProps) {
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  useRealtime(userId, online)

  const limits = useQuery({
    queryKey: ['config'],
    queryFn: ({ signal }) => api.config(signal),
    refetchOnReconnect: 'always',
    refetchOnWindowFocus: 'always',
  })

  const items = useQuery({
    queryKey: ['items', userId, page],
    queryFn: ({ signal }) => api.items(page, signal),
    refetchOnReconnect: 'always',
    placeholderData: keepPreviousData,
    select: selectPage,
  })

  const save = useMutation({
    mutationFn: async ({ text, attachments, onUploadProgress, onUploaded }: SaveDraft) => {
      let changed = false
      try {
        if (!attachments.length) {
          await api.createText(text)
          changed = true
        }
        for (const [index, attachment] of attachments.entries()) {
          await api.upload(attachment.file, text, progress => onUploadProgress({
            attachmentId: attachment.id,
            index: index + 1,
            total: attachments.length,
            progress,
          }))
          changed = true
          onUploaded(attachment.id)
        }
      } finally {
        if (changed) {
          setPage(1)
          void queryClient.invalidateQueries({ queryKey: ['items', userId] })
        }
      }
    },
  })

  const data = items.error instanceof ApiError && items.error.status === 401 ? undefined : items.data
  const lastPage = !items.isPlaceholderData && data ? Math.max(data.pages, 1) : page
  useEffect(() => {
    if (page > lastPage) setPage(lastPage)
  }, [lastPage, page])

  function refreshItems() {
    void queryClient.invalidateQueries({ queryKey: ['items', userId] })
  }

  async function updateNote(id: string, text: string) {
    const updated = await api.updateNote(id, text)
    queryClient.setQueriesData<ItemsPage>({ queryKey: ['items', userId] }, current => {
      if (!current?.items.some(item => item.id === id)) return current
      return { ...current, items: current.items.map(item => item.id === id ? updated : item) }
    })
    refreshItems()
  }

  async function deleteNote(id: string) {
    await api.deleteNote(id)
    refreshItems()
  }

  async function deleteItems(ids: string[]) {
    await api.deleteItems(ids)
    await queryClient.invalidateQueries({ queryKey: ['items', userId] })
  }

  return (
    <SharedWorkspace limits={limits.data} items={data?.items ?? emptyItems} online={online} loading={items.isPending && items.isFetching} saving={save.isPending}
      onSave={save.mutateAsync} onUpdateNote={updateNote} onDeleteNote={deleteNote} onDeleteItems={deleteItems}
      onLogout={onLogout} loggingOut={loggingOut} logoutError={logoutError}>
      {!limits.data && online ? (
        <div className="mb-4 text-sm" role="status">
          <p className={limits.isError ? 'text-shared-error' : 'text-shared-muted'}>
            {limits.isError ? 'Не удалось загрузить ограничения. Создание и сохранение заметок недоступно.' : 'Загружаем настройки…'}
          </p>
          {limits.isError ? <button type="button" className={'mt-2 ' + pageButton}
            disabled={limits.isFetching} onClick={() => void limits.refetch()}>Повторить</button> : null}
        </div>
      ) : null}
      {items.isPending && online ? <p className="text-sm text-shared-muted" role="status">Загрузка…</p> : null}
      {items.isError && online ? (
        <div className="text-sm">
          <p className="text-shared-error" role="alert">{data ? 'Не удалось обновить записи.' : 'Не удалось загрузить записи.'} {items.error.message}</p>
          <button type="button" className={'mt-2 ' + pageButton}
            disabled={items.isFetching} onClick={() => void items.refetch()}>
            {items.isFetching ? 'Загрузка…' : 'Повторить'}
          </button>
        </div>
      ) : null}
      {data?.total === 0 && !items.isError ? <p className="text-sm text-shared-muted">Записей пока нет.</p> : null}
      {data && data.pages > 1 ? (
        <nav className="mt-5 flex items-center justify-between gap-2 text-center text-sm text-shared-muted" aria-label="Страницы списка">
          <button type="button" className={pageButton} disabled={page <= 1 || items.isPlaceholderData}
            onClick={() => setPage(value => value - 1)}>Назад</button>
          <span>Страница {data.page} из {data.pages}</span>
          <button type="button" className={pageButton} disabled={page >= data.pages || items.isPlaceholderData}
            onClick={() => setPage(value => value + 1)}>Далее</button>
        </nav>
      ) : null}
    </SharedWorkspace>
  )
}
