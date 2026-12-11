import type { HighlightRequest, HighlightResponse } from './highlight.worker'
import type { SourceLanguage } from './textPreviewFormats'

type OnTokens = (tokens: NonNullable<HighlightResponse['tokens']>) => void

const pending = new Map<number, OnTokens>()
let worker: Worker | undefined
let unavailable = false
let nextId = 0

function stopWorker() {
  worker?.terminate()
  worker = undefined
  pending.clear()
  unavailable = true
}

export function requestHighlight(text: string, language: SourceLanguage, onTokens: OnTokens) {
  if (unavailable) return

  const id = nextId++
  try {
    if (!worker) {
      worker = new Worker(new URL('./highlight.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<HighlightResponse>) => {
        const callback = pending.get(data.id)
        pending.delete(data.id)
        if (data.tokens) callback?.(data.tokens)
      }
      worker.onerror = stopWorker
      worker.onmessageerror = stopWorker
    }

    pending.set(id, onTokens)
    worker.postMessage({ id, text, language } satisfies HighlightRequest)
  } catch {
    stopWorker()
  }

  return () => { pending.delete(id) }
}
