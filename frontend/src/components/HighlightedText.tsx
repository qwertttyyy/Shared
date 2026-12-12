import { Fragment, memo, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { requestHighlight } from '../highlightClient'
import type { HighlightResponse } from '../highlight.worker'
import type { SourceLanguage } from '../textPreviewFormats'

type Lines = NonNullable<HighlightResponse['tokens']>
type Highlighted = { text: string; language: SourceLanguage; tokens: Lines }

function useHighlight(text: string, language?: SourceLanguage) {
  const [highlighted, setHighlighted] = useState<Highlighted>()
  useEffect(() => {
    if (!language || !text || text.length > 64_000) return
    const source = text.replace(/\r\n?/g, '\n')
    if (source.split('\n', 2001).length > 2000) return
    return requestHighlight(source, language, tokens => setHighlighted({ text, language, tokens }))
  }, [language, text])
  return highlighted?.text === text && highlighted.language === language ? highlighted.tokens : undefined
}

function syntaxLine(tokens: Lines[number]) {
  return tokens.map((token, offset) => (
    <span key={offset} className="syntax-token" style={{ '--syntax-light': token.light, '--syntax-dark': token.dark } as CSSProperties}>
      {token.content}
    </span>
  ))
}

export const HighlightedText = memo(function HighlightedText({ text, language }: { text: string; language?: SourceLanguage }) {
  const tokens = useHighlight(text, language)
  if (!tokens) return text
  return tokens.map((line, index) => <Fragment key={index}>{index > 0 ? '\n' : null}{syntaxLine(line)}</Fragment>)
})

export const CodePreview = memo(function CodePreview({ text, language, wrap }: { text: string; language?: SourceLanguage; wrap: boolean }) {
  const source = useMemo(() => text.replace(/\r\n?/g, '\n'), [text])
  const tokens = useHighlight(source, language)
  const lines = useMemo(() => source.split('\n', 4001), [source])
  const base = 'min-h-full bg-shared-code py-4 font-mono text-[13px] leading-6 [tab-size:4]'
  if (lines.length > 4000) return <pre dir="ltr" className={base + ' px-4 ' + (wrap ? 'whitespace-pre-wrap [overflow-wrap:anywhere]' : 'w-max min-w-full')}><code>{source}</code></pre>

  const numbered = lines.map((line, index) => (
    <span key={index} className="document-code-line">
      <span className="document-line-number" aria-hidden="true">{index + 1}</span>
      <span className={'min-w-0 px-4 ' + (wrap ? 'whitespace-pre-wrap [overflow-wrap:anywhere]' : '')}>
        {tokens?.[index] ? syntaxLine(tokens[index]) : line}{index < lines.length - 1 ? '\n' : ''}
      </span>
    </span>
  ))
  return <pre dir="ltr" className={base + (wrap ? '' : ' w-max min-w-full')} style={{ '--line-number-width': `${String(lines.length).length + 3}ch` } as CSSProperties}>
    <code className="block min-w-0">{numbered}</code>
  </pre>
})
