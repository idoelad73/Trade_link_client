import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import './index.css'
import router from './router/index.jsx'
import LiveUpdates from './components/shared/LiveUpdates.jsx'

createRoot(document.getElementById('app')).render(
  <StrictMode>
    <LiveUpdates />
    <RouterProvider router={router} />
  </StrictMode>
)
