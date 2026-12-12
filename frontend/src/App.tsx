import { useSyncExternalStore } from 'react'
import { onlineManager, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './api'
import { AppTitle } from './components/AppTitle'
import { AuthPage } from './components/AuthPage'
import { Dashboard } from './Dashboard'
import { ThemeMenu } from './components/ThemeMenu'

const isOnline = () => onlineManager.isOnline()

export default function App() {
  const online = useSyncExternalStore(onlineManager.subscribe, isOnline)
  const queryClient = useQueryClient()
  const session = useQuery({ queryKey: ['session'], queryFn: ({ signal }) => api.session(signal), refetchOnReconnect: 'always' })
  const logout = useMutation({
    mutationFn: api.logout,
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey: ['session'] })
      queryClient.setQueryData(['session'], null)
      queryClient.removeQueries({ queryKey: ['items'] })
    },
  })

  if (session.isPending && online) {
    return <main className="grid min-h-svh place-items-center"><p className="text-sm text-shared-muted" role="status">Загрузка…</p></main>
  }
  if (session.data === undefined) {
    return (
      <main className="grid min-h-dvh place-content-center gap-4 px-4 text-center">
        <AppTitle className="justify-center text-2xl" />
        {online ? (
          <p className="max-w-sm text-sm text-shared-error" role="alert">{session.error?.message || 'Не удалось подключиться к серверу.'}</p>
        ) : (
          <p className="max-w-sm text-sm text-shared-muted" role="status">
            Нет подключения к интернету. Shared загрузит записи, когда связь восстановится.
          </p>
        )}
        <button className="min-h-11 rounded-full bg-shared-panel px-4 text-sm font-bold ring-1 ring-shared-edge ring-inset enabled:hover:bg-shared-hover" type="button"
          disabled={session.isFetching} onClick={() => void session.refetch()}>
          {session.isFetching ? 'Подключаемся…' : 'Повторить'}
        </button>
        <div className="justify-self-center"><ThemeMenu /></div>
      </main>
    )
  }
  if (!session.data) {
    return <AuthPage online={online} onAuth={async value => {
      await queryClient.cancelQueries({ queryKey: ['session'] })
      logout.reset()
      queryClient.setQueryData(['session'], value)
    }} />
  }

  const userId = session.data.user.id
  return <Dashboard key={userId} userId={userId} online={online} onLogout={() => logout.mutate()} loggingOut={logout.isPending}
    logoutError={logout.error?.message} />
}
