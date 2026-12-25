'use client'

import { createContext, useContext, useEffect } from 'react'
import { useAuth } from '@/lib/hooks/useAuth'
import { createClient } from '@/lib/supabase/client'
import { hydrateSettingsFromProfile } from '@/lib/settings'

const AuthContext = createContext({})

export function OSProvider({ children }) {
  const auth = useAuth()
  const userId = auth.user?.id

  // Money settings saved on another device come with the profile
  useEffect(() => {
    if (!userId) return
    createClient().from('profiles').select('settings').eq('id', userId).maybeSingle()
      .then(({ data }) => { if (data) hydrateSettingsFromProfile(data, userId) })
  }, [userId])

  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>
}

export const useOSSlice = () => useContext(AuthContext)
