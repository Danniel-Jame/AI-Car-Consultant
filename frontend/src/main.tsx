import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n/config'
import App from './App.tsx'

// Global styles (design tokens + base) are imported inside App.tsx
// so they're co-located with the entry component.

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
