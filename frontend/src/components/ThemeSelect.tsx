import { ChevronDown, Monitor, Moon, Sun } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { getThemePreference, setThemePreference, subscribeToThemePreference } from '../theme'

const icons = { system: Monitor, light: Sun, dark: Moon }

export function ThemeSelect() {
  const preference = useSyncExternalStore(subscribeToThemePreference, getThemePreference)
  const Icon = icons[preference]

  return (
    <label className="relative inline-flex h-9 w-13 shrink-0 items-center justify-center gap-1 rounded-full bg-shared-panel text-shared-muted ring-1 ring-shared-edge ring-inset transition-colors hover:bg-shared-hover has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-shared-focus pointer-coarse:h-11">
      <Icon className="size-4" aria-hidden="true" />
      <ChevronDown className="size-3" aria-hidden="true" />
      <select aria-label="Тема оформления" title="Тема оформления" value={preference}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
        onChange={event => setThemePreference(event.target.value)}>
        <option value="system">Системная</option>
        <option value="light">Светлая</option>
        <option value="dark">Тёмная</option>
      </select>
    </label>
  )
}
