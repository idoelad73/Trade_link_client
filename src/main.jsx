import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import './index.css'
import router from './router/index.jsx'
import LiveUpdates from './components/shared/LiveUpdates.jsx'
import SearchWatcher from './components/shared/SearchWatcher.jsx'
import { wakeServer } from './api/public.js'

wakeServer()   // start the API server now, not at "Sign In" (api/public.js)

createRoot(document.getElementById('app')).render(
  <StrictMode>
    <LiveUpdates />
    <SearchWatcher />
    <RouterProvider router={router} />
  </StrictMode>
)
