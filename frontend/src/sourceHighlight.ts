import { createHighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import githubDark from '@shikijs/themes/github-dark-default'
import githubLight from '@shikijs/themes/github-light'
import type { SourceLanguage } from './textPreviewFormats'

const loadGrammar = {
  javascript: () => import('@shikijs/langs/javascript'),
  jsx: () => import('@shikijs/langs/jsx'),
  typescript: () => import('@shikijs/langs/typescript'),
  tsx: () => import('@shikijs/langs/tsx'),
  python: () => import('@shikijs/langs/python'),
  go: () => import('@shikijs/langs/go'),
  java: () => import('@shikijs/langs/java'),
  c: () => import('@shikijs/langs/c'),
  cpp: () => import('@shikijs/langs/cpp'),
  csharp: () => import('@shikijs/langs/csharp'),
  rust: () => import('@shikijs/langs/rust'),
  php: () => import('@shikijs/langs/php'),
  ruby: () => import('@shikijs/langs/ruby'),
  shellscript: () => import('@shikijs/langs/shellscript'),
  powershell: () => import('@shikijs/langs/powershell'),
  sql: () => import('@shikijs/langs/sql'),
  json: () => import('@shikijs/langs/json'),
  jsonc: () => import('@shikijs/langs/jsonc'),
  yaml: () => import('@shikijs/langs/yaml'),
  toml: () => import('@shikijs/langs/toml'),
  ini: () => import('@shikijs/langs/ini'),
  dotenv: () => import('@shikijs/langs/dotenv'),
  docker: () => import('@shikijs/langs/docker'),
  xml: () => import('@shikijs/langs/xml'),
  html: () => import('@shikijs/langs/html'),
  css: () => import('@shikijs/langs/css'),
} satisfies Record<SourceLanguage, () => Promise<unknown>>

const highlighter = createHighlighterCore({
  themes: [githubLight, githubDark],
  langs: [],
  engine: createJavaScriptRegexEngine(),
})
const loadedGrammars = new Map<SourceLanguage, Promise<void>>()

export async function highlightSource(text: string, language: SourceLanguage) {
  let grammar = loadedGrammars.get(language)
  if (!grammar) {
    grammar = Promise.all([highlighter, loadGrammar[language]()]).then(async ([syntax, module]) => {
      await syntax.loadLanguage(module.default)
    }).catch(error => {
      loadedGrammars.delete(language)
      throw error
    })
    loadedGrammars.set(language, grammar)
  }
  const [syntax] = await Promise.all([highlighter, grammar])
  const lines = syntax.codeToTokensWithThemes(text, {
    lang: language,
    themes: { light: githubLight.name, dark: githubDark.name },
    tokenizeMaxLineLength: 2000,
    tokenizeTimeLimit: 250,
  })
  return lines.map(line => line.map(({ content, variants }) => ({
    content,
    light: variants.light.color,
    dark: variants.dark.color,
  })))
}
