'use client'

import { useEffect } from 'react'
import { useOSSlice } from '@/lib/context/OSContext'
import { runSubscriptionAutopilotDaily } from '@/lib/utils/subscriptions'

const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID || 'dev'

async function hardReloadOnce(newVersion) {
  try {
    const guardKey = `lokios_reloaded_${newVersion}`
    if (sessionStorage.getItem(guardKey)) return
    sessionStorage.setItem(guardKey, '1')
    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.map((k) => caches.delete(k)))
    }
  } catch {}
  window.location.reload()
}

/** Service worker auto-updater + daily subscription autopilot. */
export default function AppServices() {
  const { user } = useOSSlice('auth')

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return

    let regRef = null

    const checkLiveBuild = async () => {
      if (!navigator.onLine) return
      try {
        const res = await fetch('/api/health', { cache: 'no-store' })
        if (!res.ok) return
        const data = await res.json()
        if (data?.buildId && data.buildId !== 'dev' && BUILD_ID !== 'dev' && data.buildId !== BUILD_ID) {
          await hardReloadOnce(data.buildId)
        }
      } catch {}
    }

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return
      regRef?.update?.().catch(() => {})
      checkLiveBuild()
    }

    const onSwMessage = (event) => {
      if (event?.data?.type === 'LOKIOS_SW_UPDATED' && event.data.version && event.data.version !== BUILD_ID) {
        hardReloadOnce(event.data.version)
      }
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register(`/sw.js?v=${BUILD_ID}`, { updateViaCache: 'none' })
        .then((reg) => { regRef = reg; reg.update?.().catch(() => {}) })
        .catch((e) => console.warn('SW registration failed:', e))
      navigator.serviceWorker.addEventListener('message', onSwMessage)
    }

    document.addEventListener('visibilitychange', onVisibility)
    checkLiveBuild()

    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage)
      }
    }
  }, [])

  useEffect(() => {
    if (!user?.id || !navigator.onLine) return
    const t = setTimeout(() => {
      runSubscriptionAutopilotDaily(user.id).catch((e) => console.warn('Subscription autopilot failed:', e))
    }, 2500)
    return () => clearTimeout(t)
  }, [user?.id])

  return null
}
