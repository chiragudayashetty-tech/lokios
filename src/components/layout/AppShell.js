'use client'

import { useSyncExternalStore } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Target, StickyNote, Wallet, Settings, LogOut } from 'lucide-react'
import { useOSSlice } from '@/lib/context/OSContext'
import Tap from '@/components/ui/Tap'
import AppServices from '@/components/layout/AppServices'

const NAV = [
  { href: '/goals', icon: Target, label: 'Goals' },
  { href: '/notes', icon: StickyNote, label: 'Notes' },
  { href: '/budget', icon: Wallet, label: 'Budget' },
  { href: '/settings', icon: Settings, label: 'Settings' },
]
const CHROMELESS = [/^\/$/, /^\/login/, /^\/auth\//]

export default function AppShell({ children }) {
  const pathname = usePathname() || '/'
  const router = useRouter()
  const { user, signOut } = useOSSlice('auth')
  // The server has no cached sign-in, so draw nothing until the browser takes over
  const inBrowser = useSyncExternalStore(() => () => {}, () => true, () => false)
  if (CHROMELESS.some((rx) => rx.test(pathname))) return children
  if (!inBrowser || !user) return null
  const active = (href) => pathname.startsWith(href) || (href === '/budget' && pathname === '/business')

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-header">
          <Link href="/goals" className="logo"><span className="logo-text">LokiOS</span></Link>
        </div>
        <nav className="nav-list">
          {NAV.map(({ href, icon: Icon, label }) => (
            <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined}>
              <div className={`nav-item ${active(href) ? 'active' : ''}`}><Icon size={18} /><span>{label}</span></div>
            </Link>
          ))}
        </nav>
        <div className="sidebar-footer">
          <button type="button" className="btn btn-ghost" onClick={() => confirm('Sign out of LokiOS?') && signOut()}><LogOut size={14} /> Sign out</button>
        </div>
      </aside>

      <main className="main-content"><div key={pathname} className="page-rise">{children}</div></main>
      <AppServices />

      <nav className="mobile-nav" aria-label="Primary">
        {NAV.map(({ href, icon: Icon, label }) => (
          <Tap key={href} onTap={() => router.push(href)} className={`mobile-dock-item ${active(href) ? 'is-active' : ''}`} current={active(href) ? 'page' : undefined}>
            <Icon size={19} /><span>{label}</span>
          </Tap>
        ))}
      </nav>
    </div>
  )
}
