'use client'

import { useEffect, useSyncExternalStore } from 'react'

let openCount = 0

function syncBodyClass() {
  if (typeof document === 'undefined') return
  if (openCount > 0) {
    document.body.classList.add('overlay-open')
    document.body.style.overflow = 'hidden'
  } else {
    document.body.classList.remove('overlay-open')
    document.body.style.overflow = ''
  }
}

export function useIsBrowser() {
  return useSyncExternalStore(() => () => {}, () => true, () => false)
}

/**
 * Shared overlay lifecycle:
 * - locks body scroll and hides mobile dock/FAB via `body.overlay-open`
 * - ref-counted so nested/consecutive sheets never unlock early
 * - closes on Escape
 */
export function useOverlayEffect(open, onClose) {
  useEffect(() => {
    if (!open) return
    openCount += 1
    syncBodyClass()
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      openCount = Math.max(0, openCount - 1)
      syncBodyClass()
    }
  }, [open, onClose])
}
