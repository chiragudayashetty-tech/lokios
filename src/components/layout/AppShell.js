'use client'

import { useSyncExternalStore } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CheckSquare, Target, StickyNote, Wallet, Settings, LogOut } from 'lucide-react'
import { useOSSlice } from '@/lib/context/OSContext'
import AppServices from '@/components/layout/AppServices'

const NAV = [
  { href: '/tasks', icon: CheckSquare, label: 'Tasks' },
  { href: '/goals', icon: Target, label: 'Goals' },
  { href: '/notes', icon: StickyNote, label: 'Notes' },
  { href: '/budget', icon: Wallet, label: 'Budget' },
  { href: '/settings', icon: Settings, label: 'Settings' },
]
const CHROMELESS = [/^\/$/, /^\/login/, /^\/auth\//]

export default function AppShell({ children }) {
  const pathname = usePathname() || '/'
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
          <Link href="/tasks" className="logo"><span className="logo-text">LokiOS</span></Link>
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

      <main className="main-content">{children}</main>
      <AppServices />

      <nav className="mobile-nav" aria-label="Primary">
        {NAV.map(({ href, icon: Icon, label }) => (
          <Link key={href} href={href} className={`mobile-dock-item ${active(href) ? 'is-active' : ''}`} aria-current={active(href) ? 'page' : undefined}>
            <Icon size={19} /><span>{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  )
}
