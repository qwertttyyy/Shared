import { gfmTableFromMarkdown } from 'mdast-util-gfm-table'
import { gfmTable } from 'micromark-extension-gfm-table'
import Markdown, { type Components } from 'react-markdown'
import { memo } from 'react'
import type {} from 'remark-parse'
import type { Processor } from 'unified'
import { getSourceLanguage } from '../textPreviewFormats'
import { HighlightedText } from './HighlightedText'

function remarkTables(this: Processor) {
  const data = this.data()
  const syntax = data.micromarkExtensions ??= []
  const parser = data.fromMarkdownExtensions ??= []
  syntax.push(gfmTable())
  parser.push(gfmTableFromMarkdown())
}

const remarkPlugins = [remarkTables]

const components: Components = {
  table: ({ children }) => <div className="markdown-table thin-scrollbar focus-visible:-outline-offset-2" role="region" aria-label="Таблица Markdown" tabIndex={0}>
    <table>{children}</table>
  </div>,
  th: ({ style, children }) => <th scope="col" style={style}>{children}</th>,
  img: ({ alt }) => alt ?? null,
  a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>,
  code: ({ className, children }) => {
    const hint = /^language-(\S+)$/.exec(className ?? '')?.[1]
    const language = hint ? getSourceLanguage(hint) : undefined
    return <code className={className}>
      {language && typeof children === 'string' ? <HighlightedText text={children} language={language} /> : children}
    </code>
  },
}

const inlineComponents: Components = {
  ...components,
  table: ({ children }) => <div className="markdown-table"><table>{children}</table></div>,
  a: ({ children }) => <span className="markdown-link-text">{children}</span>,
}

export default memo(function MarkdownPreview({ text, inline = false }: { text: string; inline?: boolean }) {
  const layout = inline ? 'markdown-preview--inline' : 'markdown-preview--full px-5 py-6 sm:px-10 sm:py-9'
  const Container = inline ? 'div' : 'article'
  return <Container className={'markdown-preview ' + layout}>
    <Markdown skipHtml remarkPlugins={remarkPlugins} components={inline ? inlineComponents : components}>{text}</Markdown>
  </Container>
})
