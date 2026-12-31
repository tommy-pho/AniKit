import './assets/main.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { applyStoredProfileLayoutHighlightBorderColors } from './utils/profileLayoutPreferences'
import { applyStoredAppearancePreferences } from './utils/themePreferences'

applyStoredAppearancePreferences()
applyStoredProfileLayoutHighlightBorderColors()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
