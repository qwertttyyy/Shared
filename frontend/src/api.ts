export type AppConfig = { maxFileBytes: number; maxNoteChars: number }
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
export type UploadProgress = { phase: 'sending'; percent: number | null } | { phase: 'saving' }

let csrfToken = ''
const timeoutMessage = 'Сервер не ответил вовремя. Попробуйте ещё раз.'
const connectionErrorMessage = 'Нет связи с сервером. Проверьте подключение и повторите.'

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

class RequestTimeoutError extends Error {}

function responseError(status: number, body: { error?: string } | null) {
  return new ApiError(body?.error || `Ошибка запроса (${status})`, status)
}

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
      throw responseError(response.status, body)
    }
    return await response.json() as T
  } catch (error) {
    if (timedOut) throw new RequestTimeoutError(timeoutMessage)
    if (error instanceof TypeError && !controller.signal.aborted) {
      throw new Error(connectionErrorMessage)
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
  async config(signal?: AbortSignal): Promise<AppConfig> {
    const value = await request<AppConfig>('/config', { signal, cache: 'no-store' })
    if (!Number.isSafeInteger(value.maxFileBytes) || value.maxFileBytes < 1
      || !Number.isSafeInteger(value.maxNoteChars) || value.maxNoteChars < 1) {
      throw new Error('Сервер вернул неверные настройки ограничений.')
    }
    return value
  },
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
  textPreview(id: string, signal: AbortSignal, offset?: number) {
    const path = '/items/' + encodeURIComponent(id) + '/text-preview'
    return request<{ text: string; nextOffset?: number }>(offset === undefined ? path : `${path}?offset=${offset}`, { signal })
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
  upload(file: File, caption: string, onProgress: (progress: UploadProgress) => void) {
    const body = new FormData()
    body.append('file', file)
    body.append('caption', caption)

    return new Promise<Item>((resolve, reject) => {
      const request = new XMLHttpRequest()
      request.open('POST', '/api/items/file')
      request.responseType = 'json'
      request.timeout = 120_000
      if (csrfToken) request.setRequestHeader('X-CSRF-Token', csrfToken)

      request.upload.onprogress = ({ lengthComputable, loaded, total }) => {
        const percent = lengthComputable && total > 0 ? Math.floor(100 * loaded / total) : null
        onProgress({ phase: 'sending', percent })
      }
      request.upload.onload = () => onProgress({ phase: 'saving' })
      request.onload = () => {
        if (request.status !== 201) {
          reject(responseError(request.status, request.response))
          return
        }
        const item = request.response as Item | null
        if (!item || item.type !== 'file' || typeof item.id !== 'string') {
          reject(new Error('Не удалось прочитать ответ сервера.'))
          return
        }
        resolve(item)
      }
      request.onerror = () => reject(new Error(connectionErrorMessage))
      request.ontimeout = () => reject(new RequestTimeoutError(timeoutMessage))
      request.onabort = () => reject(new DOMException('Запрос отменён.', 'AbortError'))

      onProgress({ phase: 'sending', percent: null })
      request.send(body)
    })
  },
}
