import '@fontsource-variable/manrope'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data === 'today') location.hash = 'today'
  })
  window.addEventListener('load', () =>
    navigator.serviceWorker.register('/sw.js').catch(() => {
      console.warn('Офлайн-кеш недоступен. Проверьте подключение и разрешения браузера.')
    }),
  )
}
