'use client'

import React from 'react'

function isChunkError(error) {
  const msg = String(error?.message || error || '')
  return /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|CSS_CHUNK_LOAD_FAILED/i.test(msg)
}

async function hardRecover() {
  try {
    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.map((k) => caches.delete(k)))
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations()
      await Promise.all(regs.map((r) => r.unregister()))
    }
  } catch {}
  window.location.reload()
}

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null, recovering: false }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error) {
    console.error('LokiOS ErrorBoundary caught:', error)
    // Auto-recover once from stale cached chunk errors right after a deploy
    if (typeof window !== 'undefined' && isChunkError(error)) {
      const key = 'lokios_chunk_reload_ts'
      const last = Number(sessionStorage.getItem(key) || 0)
      if (Date.now() - last > 15000) {
        sessionStorage.setItem(key, String(Date.now()))
        this.setState({ recovering: true })
        hardRecover()
      }
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children

    const chunk = isChunkError(this.state.error)
    return (
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          background: 'radial-gradient(800px 420px at 50% 0%, rgba(52, 211, 153, 0.14), transparent 65%), #05070b',
          color: '#f8fafc',
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: 440,
            width: '100%',
            background: '#0e131b',
            border: '1px solid rgba(226, 232, 240, 0.12)',
            borderRadius: 24,
            padding: 28,
            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
          }}
        >
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              background: 'rgba(52, 211, 153, 0.16)',
              color: '#6ee7b7',
              display: 'grid',
              placeItems: 'center',
              fontSize: 20,
              fontWeight: 800,
              marginBottom: 18,
            }}
          >
            L
          </div>
          <h1
            style={{
              fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
              fontSize: 24,
              fontWeight: 800,
              letterSpacing: '-0.03em',
              margin: '0 0 8px',
              color: '#f8fafc',
            }}
          >
            {this.state.recovering || chunk ? 'Updating LokiOS…' : 'Something went wrong'}
          </h1>
          <p style={{ fontSize: 14, lineHeight: 1.6, color: '#cbd5e1', margin: '0 0 20px' }}>
            {this.state.recovering || chunk
              ? 'A new version of LokiOS is ready. Tap refresh to load the latest update cleanly.'
              : 'Your data is safe in Supabase. Refresh to continue.'}
          </p>
          {!chunk && this.state.error?.message && (
            <div
              style={{
                background: '#161d28',
                border: '1px solid rgba(251, 113, 133, 0.3)',
                borderRadius: 14,
                padding: 12,
                marginBottom: 20,
                fontSize: 12,
                color: '#fda4af',
                overflowX: 'auto',
              }}
            >
              {this.state.error.message}
            </div>
          )}
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              onClick={hardRecover}
              style={{
                flex: 1,
                border: 'none',
                borderRadius: 14,
                padding: '12px 18px',
                fontSize: 14,
                fontWeight: 700,
                background: '#34d399',
                color: '#03150d',
                cursor: 'pointer',
              }}
            >
              Refresh App
            </button>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, error: null, recovering: false })}
              style={{
                border: '1px solid rgba(226, 232, 240, 0.16)',
                borderRadius: 14,
                padding: '12px 16px',
                fontSize: 14,
                fontWeight: 600,
                background: 'rgba(255, 255, 255, 0.06)',
                color: '#f8fafc',
                cursor: 'pointer',
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    )
  }
}
