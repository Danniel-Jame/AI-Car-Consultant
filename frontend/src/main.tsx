import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n/config'
import App from './App.tsx'
import { initMonitoring, Sentry } from './lib/monitoring'

// Initialise error monitoring + analytics before the first render. Both are
// no-ops when their env vars are absent.
initMonitoring()

// Global styles (design tokens + base) are imported inside App.tsx
// so they're co-located with the entry component.

function ErrorFallback() {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '1.25rem',
        padding: '2rem',
        textAlign: 'center',
        fontFamily: 'system-ui, sans-serif',
        color: '#111',
        background: '#fff',
      }}
    >
      <p style={{ margin: 0, fontSize: '1.05rem' }}>
        Đã có lỗi xảy ra. Vui lòng tải lại trang.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        style={{
          padding: '0.6rem 1.4rem',
          border: 'none',
          borderRadius: '9999px',
          background: '#111',
          color: '#fff',
          fontSize: '0.95rem',
          cursor: 'pointer',
        }}
      >
        Tải lại trang
      </button>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Sentry.ErrorBoundary fallback={<ErrorFallback />}>
      <App />
    </Sentry.ErrorBoundary>
  </StrictMode>,
)
