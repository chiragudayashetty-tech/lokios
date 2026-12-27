'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Wallet, History, BarChart3, Landmark, Target, Settings, LogOut, Plus } from 'lucide-react'
import { useOSSlice } from '@/lib/context/OSContext'
import { useSettings } from '@/lib/hooks/useSettings'
import { applyVisualSettings } from '@/lib/settings'
import Tap from '@/components/ui/Tap'
import AppServices from '@/components/layout/AppServices'
import QuickAddSheet from '@/components/budget/QuickAddSheet'

const SIDEBAR_NAV = [
  { href: '/budget', icon: Wallet, label: 'Today' },
  { href: '/history', icon: History, label: 'History' },
  { href: '/insights', icon: BarChart3, label: 'Insights' },
  { href: '/accounts', icon: Landmark, label: 'Accounts' },
  { href: '/goals', icon: Target, label: 'Goals & Tools' },
  { href: '/settings', icon: Settings, label: 'Settings' },
]

const MOBILE_NAV = [
  { href: '/budget', icon: Wallet, label: 'Today' },
  { href: '/history', icon: History, label: 'History' },
  { href: '/insights', icon: BarChart3, label: 'Insights' },
  { href: '/accounts', icon: Landmark, label: 'Accounts' },
  { href: '/goals', icon: Target, label: 'Goals' },
]

const CHROMELESS = [/^\/$/, /^\/login/, /^\/auth\//]

export default function AppShell({ children }) {
  const pathname = usePathname() || '/'
  const router = useRouter()
  const { user, signOut } = useOSSlice('auth')
  const settings = useSettings()
  const [quickOpen, setQuickOpen] = useState(false)

  const inBrowser = useSyncExternalStore(() => () => {}, () => true, () => false)

  useEffect(() => {
    applyVisualSettings(settings)
  }, [settings])

  useEffect(() => {
    const onOpen = () => setQuickOpen(true)
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setQuickOpen(true)
      }
    }
    window.addEventListener('lokios:quickadd', onOpen)
    window.addEventListener('keydown', onKey)
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('add') === '1') {
      queueMicrotask(() => setQuickOpen(true))
    }
    return () => {
      window.removeEventListener('lokios:quickadd', onOpen)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  if (CHROMELESS.some((rx) => rx.test(pathname))) return children
  if (!inBrowser || !user) return null

  const active = (href) => pathname.startsWith(href) || (href === '/budget' && pathname === '/business')

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-header">
          <Link href="/budget" className="logo flex items-center gap-2.5">
            <span
              className="w-7 h-7 rounded-xl grid place-items-center text-xs font-extrabold text-black"
              style={{ background: 'var(--lm-accent)' }}
            >
              L
            </span>
            <span className="logo-text">LokiOS</span>
          </Link>
        </div>
        <div className="px-3 mb-2">
          <button type="button" onClick={() => setQuickOpen(true)} className="lm-btn-primary w-full">
            <Plus size={16} strokeWidth={2.5} /> Quick Add
          </button>
        </div>
        <nav className="nav-list">
          {SIDEBAR_NAV.map(({ href, icon: Icon, label }) => (
            <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined}>
              <div className={`nav-item ${active(href) ? 'active' : ''}`}>
                <Icon size={18} />
                <span>{label}</span>
              </div>
            </Link>
          ))}
        </nav>
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn btn-ghost w-full justify-start"
            onClick={() => confirm('Sign out of LokiOS?') && signOut()}
          >
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </aside>

      <main className="main-content">
        <div key={pathname} className="page-rise">{children}</div>
      </main>
      <AppServices />

      {!quickOpen && (
        <button
          type="button"
          onClick={() => setQuickOpen(true)}
          className="lm-fab"
          aria-label="Quick add transaction"
        >
          <Plus size={22} strokeWidth={2.6} />
          <span className="hidden lg:inline text-sm font-bold">Add</span>
        </button>
      )}

      <nav className="mobile-nav" aria-label="Primary">
        {MOBILE_NAV.map(({ href, icon: Icon, label }) => (
          <Tap
            key={href}
            onTap={() => router.push(href)}
            className={`mobile-dock-item ${active(href) ? 'is-active' : ''}`}
            current={active(href) ? 'page' : undefined}
          >
            <Icon size={19} />
            <span>{label}</span>
          </Tap>
        ))}
      </nav>

      <QuickAddSheet
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        userId={user?.id}
        onSaved={() => {
          window.dispatchEvent(new CustomEvent('lokios:money-changed'))
        }}
      />
    </div>
  )
}
