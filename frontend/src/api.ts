export type User = { id: string; login: string; created_at: string }
export type Session = { user: User; csrf_token: string }
export type Item = {
  id: string
  type: 'text' | 'file'
  text?: string
  caption?: string
  original_filename?: string
  content_type?: string
  size?: number
  created_at: string
}
export type ItemsPage = { items: Item[]; total: number; page: number; page_size: number; pages: number }

let csrfToken = ''

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

class RequestTimeoutError extends Error {}

export function retryRead(failureCount: number, error: Error) {
  return failureCount < 1 && !(error instanceof RequestTimeoutError)
    && (!(error instanceof ApiError) || error.status >= 500)
}

async function request<T>(path: string, options: RequestInit = {}, timeoutMs = 12_000): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  if (csrfToken && options.method && options.method.toUpperCase() !== 'GET') headers.set('X-CSRF-Token', csrfToken)

  const { signal } = options
  const controller = new AbortController()
  const cancel = () => controller.abort()
  if (signal?.aborted) cancel()
  else signal?.addEventListener('abort', cancel, { once: true })

  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  try {
    const response = await fetch(`/api${path}`, { ...options, headers, credentials: 'same-origin', signal: controller.signal })
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { error?: string } | null
      throw new ApiError(body?.error || `Ошибка запроса (${response.status})`, response.status)
    }
    return await response.json() as T
  } catch (error) {
    if (timedOut) throw new RequestTimeoutError('Сервер не ответил вовремя. Попробуйте ещё раз.')
    if (error instanceof TypeError && !controller.signal.aborted) {
      throw new Error('Нет связи с сервером. Проверьте подключение и повторите.')
    }
    throw error
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
}

function rememberSession(session: Session): Session {
  csrfToken = session.csrf_token
  return session
}

export const api = {
  async session(signal?: AbortSignal): Promise<Session | null> {
    try {
      const session = await request<Session>('/auth/me', { signal })
      if (signal?.aborted) throw new DOMException('Запрос отменён.', 'AbortError')
      return rememberSession(session)
    } catch (error) {
      if (!signal?.aborted && error instanceof ApiError && error.status === 401) {
        csrfToken = ''
        return null
      }
      throw error
    }
  },
  login(login: string, password: string) {
    return request<Session>('/auth/login', { method: 'POST', body: JSON.stringify({ login, password }) }).then(rememberSession)
  },
  register(login: string, password: string) {
    return request<Session>('/auth/register', { method: 'POST', body: JSON.stringify({ login, password }) }).then(rememberSession)
  },
  async logout() {
    await request<{ ok: boolean }>('/auth/logout', { method: 'POST' })
    csrfToken = ''
  },
  items(page: number, signal: AbortSignal) {
    return request<ItemsPage>(`/items?page=${page}`, { signal })
  },
  textPreview(id: string, signal: AbortSignal) {
    return request<{ text: string }>('/items/' + encodeURIComponent(id) + '/text-preview', { signal })
  },
  createText(text: string) {
    return request<Item>('/items/text', { method: 'POST', body: JSON.stringify({ text }) })
  },
  updateNote(id: string, text: string) {
    return request<Item>('/items/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ text }) })
  },
  deleteNote(id: string) {
    return request<{ ok: boolean }>('/items/' + encodeURIComponent(id), { method: 'DELETE' })
  },
  deleteItems(ids: string[]) {
    return request<{ deleted: number }>('/items/batch-delete', { method: 'POST', body: JSON.stringify({ ids }) })
  },
  upload(file: File, caption: string) {
    const body = new FormData()
    body.append('file', file)
    body.append('caption', caption)
    return request<Item>('/items/file', { method: 'POST', body }, 120_000)
  },
}
