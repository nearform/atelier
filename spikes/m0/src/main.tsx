import { createRoot } from 'react-dom/client'
import { App } from './App.js'
import '@ui-sdk/core/web.css'
import './styles.css'

createRoot(document.getElementById('root')!).render(<App />)
