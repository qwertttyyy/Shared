import { useLayoutEffect, useRef, type RefObject } from 'react'

export function useModalDialog(initialFocus?: RefObject<HTMLElement | null>) {
  const dialog = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const panel = dialog.current
    if (!panel) return

    const root = document.documentElement
    const needsCompensation = !CSS.supports('scrollbar-gutter: stable')
    if (needsCompensation) {
      root.style.setProperty('--modal-scrollbar-width', Math.max(0, window.innerWidth - root.clientWidth) + 'px')
    }

    panel.showModal()
    initialFocus?.current?.focus({ preventScroll: true })
    return () => {
      panel.close()
      if (needsCompensation) root.style.removeProperty('--modal-scrollbar-width')
    }
  }, [initialFocus])

  return dialog
}
