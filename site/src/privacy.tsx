import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import policy from '../../docs/PRIVACY_POLICY.md?raw'
import { Footer } from './Footer.tsx'
import { Markdown } from './markdown.tsx'
import { Nav } from './Nav.tsx'
import './styles.css'

const root = document.getElementById('root')
if (root === null) throw new Error('Missing #root')
createRoot(root).render(
  <StrictMode>
    <Nav />
    <main className="prose mx-auto max-w-3xl px-5 pt-14 pb-20">
      <Markdown text={policy} />
    </main>
    <Footer />
  </StrictMode>,
)
