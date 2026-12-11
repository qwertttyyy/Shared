import { Fragment, memo, useEffect, useState, type CSSProperties } from 'react'
import { requestHighlight } from '../highlightClient'
import type { HighlightResponse } from '../highlight.worker'
import type { SourceLanguage } from '../textPreviewFormats'

type Highlighted = {
  text: string
  language: SourceLanguage
  tokens: NonNullable<HighlightResponse['tokens']>
}

export const HighlightedText = memo(function HighlightedText({ text, language }: { text: string; language?: SourceLanguage }) {
  const [highlighted, setHighlighted] = useState<Highlighted>()

  useEffect(() => {
    if (!language || !text || text.length > 64_000) return
    const source = text.replace(/\r\n?/g, '\n')
    if (source.split('\n', 2001).length > 2000) return
    return requestHighlight(source, language, tokens => setHighlighted({ text, language, tokens }))
  }, [language, text])

  if (highlighted?.text !== text || highlighted.language !== language) return text

  return highlighted.tokens.map((line, index) => (
    <Fragment key={index}>
      {index > 0 ? '\n' : null}
      {line.map((token, offset) => (
        <span key={offset} className="syntax-token" style={{ '--syntax-light': token.light, '--syntax-dark': token.dark } as CSSProperties}>
          {token.content}
        </span>
      ))}
    </Fragment>
  ))
})
