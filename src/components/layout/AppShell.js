'use client'

import { useState, useEffect, useRef, createContext, useContext, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { useOSSlice } from '@/lib/context/OSContext'
import { motion } from 'framer-motion'
import { Target, CheckSquare, Wallet, StickyNote, Sun, Settings, LogOut, Flame } from 'lucide-react'
import XPToastStack from '@/components/ui/XPToastStack'
import CharacterCapsuleHUD from '@/components/ui/CharacterCapsuleHUD'
import LevelUpCelebration from '@/components/ui/LevelUpCelebration'
import AppServices from '@/components/layout/AppServices'
import RestartLock from '@/components/layout/RestartLock'
import HiatusScreen from '@/components/layout/HiatusScreen'
import { isLockedPath, isHiatusDay, isHiatusOpenPath } from '@/lib/utils/restart'
import { calculateLevel } from '@/lib/utils/xp'
import { hapticTap } from '@/lib/utils/celebrate'

const NAV_ITEMS = [
  { href: '/today', icon: Sun, label: 'Today', group: 'Core' },
  { href: '/tasks', icon: CheckSquare, label: 'Tasks', group: 'Core' },
  { href: '/budget', icon: Wallet, label: 'Budget', group: 'Core' },
  { href: '/goals', icon: Target, label: 'Goals', group: 'Core' },
  { href: '/notes', icon: StickyNote, label: 'Notes', group: 'Core' },
  { href: '/settings', icon: Settings, label: 'Settings', group: 'System' },
]
const NAV_GROUPS = ['Core', 'System']
const DOCK_ITEMS = NAV_ITEMS.filter((i) => i.group === 'Core')

const pillSpring = { type: 'spring', stiffness: 460, damping: 36 }

const noopSubscribe = () => () => {}
function useHasMounted() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false)
}

const CHROMELESS = [/^\/$/, /^\/login/, /^\/p\//, /^\/auth\//]
const ShellContext = createContext(false)

export function PersistentShell({ children }) {
  const pathname = usePathname() || '/'
  const hasMounted = useHasMounted()
  const [hiatus, setHiatus] = useState(() => isHiatusDay())
  useEffect(() => {
    const t = setInterval(() => setHiatus(isHiatusDay()), 1000)
    return () => clearInterval(t)
  }, [])
  const chromeless = CHROMELESS.some((rx) => rx.test(pathname))
  if (!chromeless) {
    if (!hasMounted) return null
    if (hiatus && !isHiatusOpenPath(pathname)) return <HiatusScreen />
  }
  if (chromeless) return children
  return (
    <ShellContext.Provider value={true}>
      <AppShellFrame>{children}</AppShellFrame>
    </ShellContext.Provider>
  )
}

export default function AppShell({ children }) {
  const insideShell = useContext(ShellContext)
  if (insideShell) return children
  return <AppShellFrame>{children}</AppShellFrame>
}

function AppShellFrame({ children }) {
  const pathname = usePathname()
  const mainRef = useRef(null)
  const hasMounted = useHasMounted()
  const auth = useOSSlice('auth')
  const { profile } = useOSSlice('profile')
  const { dailyMomentum, feedbackEvents = [], dismissFeedback } = useOSSlice('xp')
  const { user } = auth

  useEffect(() => {
    mainRef.current?.scrollTo?.(0, 0)
    window.scrollTo(0, 0)
  }, [pathname])

  // One-time backup-first localStorage reset so old cached progress clears cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return
    const FLAG = 'lokios_fresh_start_20261221'
    try {
      if (localStorage.getItem(FLAG)) return
      const backup = {}
      const keepPrefixes = ['sb-', 'lokios_cached_user', 'lokios_theme', 'lokios_settings', 'lokios_pwa_dismissed', 'lokios_fresh_start_']
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        if (!k) continue
        if (k.startsWith('lokios_') && !keepPrefixes.some((p) => k.startsWith(p))) {
          backup[k] = localStorage.getItem(k)
        }
      }
      if (Object.keys(backup).length > 0) {
        localStorage.setItem('lokios_backup_20261221', JSON.stringify(backup))
        for (const k of Object.keys(backup)) localStorage.removeItem(k)
      }
      localStorage.setItem(FLAG, new Date().toISOString())
      window.dispatchEvent(new CustomEvent('lokios:focus-rules-changed'))
    } catch {}
  }, [])

  if (!user || !hasMounted) return null

  const totalXp = Math.max(0, Number(profile?.total_xp) || 0)
  const level = calculateLevel(totalXp)

  const confirmSignOut = () => {
    if (confirm('Sign out of LokiOS?')) auth.signOut()
  }

  const isRouteActive = (href) => {
    if (href === '/budget') return pathname === '/budget' || pathname === '/business'
    return pathname === href || (href !== '/today' && pathname?.startsWith(`${href}/`))
  }

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <Link href="/today" className="logo" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img
              src="/icons/icon-192.png"
              alt="LokiOS"
              style={{ width: 30, height: 30, borderRadius: 9, border: '1px solid rgba(255,255,255,0.12)', objectFit: 'cover' }}
            />
            <span className="logo-text">LokiOS</span>
          </Link>
        </div>

        <nav className="nav-list">
          {NAV_GROUPS.map((group) => (
            <div key={group} className="flex flex-col gap-0.5">
              <span className="nav-group-label">{group}</span>
              {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                const isActive = isRouteActive(item.href)
                const Icon = item.icon
                return (
                  <Link key={item.href} href={item.href}>
                    <div className={`nav-item ${isActive ? 'active' : ''}`}>
                      {isActive && <motion.span layoutId="sidebar-active-pill" className="nav-active-pill" transition={pillSpring} />}
                      <Icon size={18} strokeWidth={isActive ? 2.1 : 1.7} />
                      <span>{item.label}</span>
                    </div>
                  </Link>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <Link href="/xp" className="sidebar-user" style={{ textDecoration: 'none' }}>
            <Flame size={17} color="#fb923c" />
            <div className="flex-col">
              <span className="text-sm font-semibold text-white">Level {level}</span>
              <span className="text-[11px] text-zinc-400 tabular-nums">{totalXp.toLocaleString()} XP</span>
            </div>
          </Link>
          <button
            onClick={confirmSignOut}
            className="w-full mt-2 flex items-center justify-center gap-1.5 p-2 rounded-xl border border-white/[0.07] text-zinc-400 hover:text-rose-300 transition-colors text-xs font-medium"
          >
            <LogOut size={13} />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-content" ref={mainRef}>
        <CharacterCapsuleHUD profile={profile} dailyMomentum={dailyMomentum} />
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        >
          {isLockedPath(pathname || '/') ? <RestartLock /> : children}
        </motion.div>
      </main>

      <XPToastStack events={feedbackEvents} onDismiss={dismissFeedback} />
      <AppServices />
      <LevelUpCelebration level={level} rankTitle="" />

      {/* Mobile Floating 5-Tab Dock */}
      <nav className="mobile-nav" aria-label="Primary">
        {DOCK_ITEMS.map((item) => {
          const isActive = isRouteActive(item.href)
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => hapticTap()}
              className={`mobile-dock-item ${isActive ? 'is-active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
            >
              {isActive && <motion.span layoutId="dock-active-pill" className="mobile-dock-pill" transition={pillSpring} />}
              <Icon size={19} strokeWidth={isActive ? 2.2 : 1.75} />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
