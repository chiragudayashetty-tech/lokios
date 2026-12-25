import './globals.css'
import './design-overrides.css'
import './dashboard-overrides.css'
import './mobile-premium.css'
import './opal.css'
import './app-features.css'
import './round2.css'
import './tailwind.css'
import './iphone-opal.css'
import { Inter, Plus_Jakarta_Sans } from 'next/font/google'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })
const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['500', '600', '700', '800'], variable: '--font-jakarta', display: 'swap' })

export const metadata = {
  title: 'LokiOS',
  description: 'Tasks, goals, notes and money.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'LokiOS',
  },
  icons: {
    icon: '/icons/icon-192.png',
    apple: '/icons/apple-touch-icon.png',
  },
}

export const viewport = {
  themeColor: '#0d1112',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
}

import { OSProvider } from '@/lib/context/OSContext'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import AppShell from '@/components/layout/AppShell'

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable}`} data-season="winter" suppressHydrationWarning>
      <body>
        <ErrorBoundary>
          <OSProvider>
            <AppShell>{children}</AppShell>
          </OSProvider>
        </ErrorBoundary>
      </body>
    </html>
  )
}
