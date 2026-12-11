import { highlightSource } from './sourceHighlight'
import type { SourceLanguage } from './textPreviewFormats'

export type HighlightRequest = { id: number; text: string; language: SourceLanguage }
export type HighlightResponse = { id: number; tokens?: Awaited<ReturnType<typeof highlightSource>> }

self.addEventListener('message', async (event: MessageEvent<HighlightRequest>) => {
  const { id, text, language } = event.data
  const response: HighlightResponse = { id }
  try {
    response.tokens = await highlightSource(text, language)
  } catch {
    // The preview can show the source when loading or tokenizing a grammar fails.
  }
  self.postMessage(response)
})
