import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyStoredTheme } from './ui/theme'
import { MessageHost } from './ui/messages/MessageHost'
import { CrashGuard } from './ui/CrashScreen'

applyStoredTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* A render error shows the crash screen; messages stay, for Guard's word on its download. */}
    <CrashGuard>
      <App />
    </CrashGuard>
    <MessageHost />
  </StrictMode>,
)
