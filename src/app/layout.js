import './globals.css'
import './design-overrides.css'
import './dashboard-overrides.css'
import './mobile-premium.css'
import './opal.css'
import './app-features.css'
import './round2.css'
import './tailwind.css'
import './iphone-opal.css'
import './money-os.css'

export const metadata = {
  title: 'LokiOS — Money, Goals & Expenses',
  description: 'Personal finance command center: expenses, budgets, UPI capture, insights, goals, split bills, and India tax calculators.',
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
  themeColor: '#05070b',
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
    <html lang="en" data-accent="emerald" data-surface="obsidian" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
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
