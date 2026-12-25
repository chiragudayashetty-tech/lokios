'use client'

import { useEffect } from 'react'
import { useOSSlice } from '@/lib/context/OSContext'
import { runSubscriptionAutopilotDaily } from '@/lib/utils/subscriptions'

/** Service worker and the daily subscription charges. */
export default function AppServices() {
  const { user } = useOSSlice('auth')

  useEffect(() => {
    // Production only: in dev it would cache hot-reloaded code
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register(`/sw.js?v=${process.env.NEXT_PUBLIC_BUILD_ID || 'dev'}`).catch((e) => console.warn('SW registration failed:', e))
  }, [])

  useEffect(() => {
    if (!user?.id || !navigator.onLine) return
    const t = setTimeout(() => { runSubscriptionAutopilotDaily(user.id).catch((e) => console.warn('Subscription autopilot failed:', e)) }, 2500)
    return () => clearTimeout(t)
  }, [user?.id])

  return null
}
