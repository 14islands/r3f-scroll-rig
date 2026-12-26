import { createRoot } from 'react-dom/client'

import '@fontsource-variable/inter-tight'
import '@fontsource/geist-mono/400.css'
import '@14islands/r3f-scroll-rig/css'
import './styles/global.css'

import { App } from './App'

createRoot(document.getElementById('root')!).render(<App />)
