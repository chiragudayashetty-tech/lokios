'use client'

import MoneySection from '@/components/settings/MoneySection'
import DataSection from '@/components/settings/DataSection'
import { useOSSlice } from '@/lib/context/OSContext'
import { useSettings } from '@/lib/hooks/useSettings'
import { saveSettings } from '@/lib/settings'

export default function SettingsPage() {
  const { user, signOut } = useOSSlice('auth')
  const s = useSettings()
  return (
    <div className="page-container settings-page set-page">
      <h1 className="page-title">Settings</h1>
      <MoneySection s={s} update={(patch) => saveSettings(patch, user?.id)} />
      <DataSection user={user} />
      <button type="button" className="btn btn-ghost" onClick={() => confirm('Sign out of LokiOS?') && signOut()}>Sign out</button>
    </div>
  )
}
