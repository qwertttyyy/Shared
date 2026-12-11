import React from 'react'
import ReactDOM from 'react-dom/client'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { retryRead } from './api'
import { AppUpdateNotice } from './components/PwaControls'
import { startPwa } from './pwa'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, retry: retryRead, networkMode: 'always', refetchOnWindowFocus: true },
    mutations: { networkMode: 'always' },
  },
})

onlineManager.setEventListener(setOnline => {
  const sync = () => setOnline(navigator.onLine)
  const resume = () => {
    const wasOnline = onlineManager.isOnline()
    sync()
    if (wasOnline && navigator.onLine && !document.hidden) {
      void queryClient.refetchQueries({
        type: 'active',
        predicate: query => query.state.status === 'error',
      }, { cancelRefetch: false })
    }
  }
  const resumeEvents = ['online', 'pageshow'] as const
  sync()
  for (const event of resumeEvents) window.addEventListener(event, resume)
  window.addEventListener('offline', sync)
  document.addEventListener('visibilitychange', resume)
  return () => {
    for (const event of resumeEvents) window.removeEventListener(event, resume)
    window.removeEventListener('offline', sync)
    document.removeEventListener('visibilitychange', resume)
  }
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
      <AppUpdateNotice />
    </QueryClientProvider>
  </React.StrictMode>,
)
startPwa()
