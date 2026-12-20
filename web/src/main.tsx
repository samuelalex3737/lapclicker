import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App.tsx'
import { loadBook } from './store/laptops.ts'
import { applyTheme, useUi } from './store/ui.ts'
import './styles.css'

const container = document.getElementById('root')
if (container === null) {
  throw new Error('Missing #root element in index.html')
}

applyTheme(useUi.getState().theme)

async function boot(root: HTMLElement): Promise<void> {
  if (__ANDROID__) await loadBook()
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

void boot(container)
