import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { getThemePreference, setThemePreference, subscribeToThemePreference } from '../theme'

const options = {
  system: { label: 'Системная', icon: Monitor },
  light: { label: 'Светлая', icon: Sun },
  dark: { label: 'Тёмная', icon: Moon },
}

export function ThemeMenu({ compact = false }: { compact?: boolean }) {
  const preference = useSyncExternalStore(subscribeToThemePreference, getThemePreference)
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const Icon = options[preference].icon

  useLayoutEffect(() => {
    if (open) menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true })
  }, [open])

  useEffect(() => {
    if (!open) return
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismissOutside)
    return () => document.removeEventListener('pointerdown', dismissOutside)
  }, [open])

  function closeMenu() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
      }
      closeMenu()
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
    const index = buttons.findIndex(button => button === document.activeElement)
    const last = buttons.length - 1
    let next = 0
    if (event.key === 'End') next = last
    if (event.key === 'ArrowDown') next = index === last ? 0 : index + 1
    if (event.key === 'ArrowUp') next = index <= 0 ? last : index - 1
    buttons[next]?.focus({ preventScroll: true })
  }

  return (
    <div ref={container} className="relative shrink-0" onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }}>
      <button ref={trigger} type="button" aria-label="Тема оформления" aria-haspopup="menu" aria-expanded={open}
        aria-controls={open ? menuId : undefined} title="Тема оформления" onClick={() => setOpen(value => !value)}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setOpen(true)
          }
        }}
        className={'inline-flex h-9 min-w-9 select-none items-center justify-center gap-2 rounded-full text-[13px] font-semibold text-shared-muted transition-colors hover:bg-shared-hover hover:text-shared-ink aria-expanded:bg-shared-hover aria-expanded:text-shared-ink pointer-coarse:h-11 pointer-coarse:min-w-11 ' + (compact ? '' : 'sm:px-2.5')}>
        <Icon className="size-[17px]" aria-hidden="true" />
        {compact ? null : <span className="hidden sm:inline">Тема</span>}
      </button>
      {open ? (
        <div ref={menu} id={menuId} role="menu" aria-label="Тема оформления" onKeyDown={navigate}
          className="theme-menu absolute end-0 top-full z-30 mt-2 grid w-44 gap-0.5 rounded-[24px] border border-shared-edge bg-shared-panel p-1.5 shadow-shared-float">
          {Object.entries(options).map(([value, { label, icon: OptionIcon }]) => (
            <button key={value} type="button" role="menuitemradio" aria-checked={preference === value} tabIndex={-1}
              onClick={() => { setThemePreference(value); closeMenu() }}
              className="flex min-h-9 select-none items-center gap-2.5 rounded-full px-3 text-left text-[13px] font-semibold text-shared-ink transition-colors hover:bg-shared-hover aria-checked:bg-shared-field focus-visible:-outline-offset-2 pointer-coarse:min-h-11">
              <OptionIcon className="size-4 shrink-0 text-shared-muted" aria-hidden="true" />
              {label}
              {preference === value ? <Check className="ms-auto size-4" aria-hidden="true" /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
