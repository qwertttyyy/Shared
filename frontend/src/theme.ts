export type ThemePreference = 'system' | 'light' | 'dark'

const storageKey = 'shared.theme'
const root = document.documentElement
const browserColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
const systemScheme = window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

function parsePreference(value: unknown): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system'
}

let preference = parsePreference(root.dataset.themePreference)

function applyTheme() {
  root.dataset.theme = preference === 'system' ? (systemScheme.matches ? 'dark' : 'light') : preference
  if (browserColor) browserColor.content = getComputedStyle(root).getPropertyValue('--color-shared-bg').trim()
}

function updatePreference(value: ThemePreference) {
  if (preference === value) return
  preference = value
  root.dataset.themePreference = value
  applyTheme()
  listeners.forEach(listener => listener())
}

systemScheme.addEventListener('change', () => {
  if (preference === 'system') applyTheme()
})

window.addEventListener('storage', event => {
  if (event.storageArea === localStorage && (event.key === storageKey || event.key === null)) {
    updatePreference(parsePreference(event.newValue))
  }
})

export const getThemePreference = () => preference

export function subscribeToThemePreference(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function setThemePreference(value: string) {
  const next = parsePreference(value)
  updatePreference(next)
  try {
    if (next === 'system') localStorage.removeItem(storageKey)
    else localStorage.setItem(storageKey, next)
  } catch { /* The preference still applies in the current tab. */ }
}
