import { MotionConfig } from 'motion/react'
import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Choose } from './Choose.tsx'
import { Demo } from './Demo.tsx'
import { Footer } from './Footer.tsx'
import { Nav } from './Nav.tsx'
import { Questions } from './Questions.tsx'
import { Start, type WayId } from './Start.tsx'
import { StoreButtons } from './StoreButtons.tsx'
import './styles.css'

function Home() {
  const [way, setWay] = useState<WayId>('bluetooth')
  return (
    <MotionConfig reducedMotion="user">
      <Nav />
      <main>
        <section aria-labelledby="title" className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-12 pb-10 sm:pb-24 lg:grid-cols-[1fr_1.15fr] lg:gap-14 lg:pt-20 lg:pb-32">
          <div>
            <h1 id="title" className="text-[clamp(2.5rem,7.5vw,4.25rem)] font-bold">
              Your laptop, from the sofa
            </h1>
            <p className="mt-5 max-w-[44ch] text-[1.1875rem] text-soft">
              LapClicker turns your phone into a remote for your laptop. Move the mouse, type, pause the film or turn it down without getting up.
            </p>
            <div className="mt-8">
              <StoreButtons />
            </div>
          </div>
          <Demo />
        </section>
        <Choose onPick={setWay} />
        <Start picked={way} onPick={setWay} />
        <Questions />
      </main>
      <Footer />
    </MotionConfig>
  )
}

const root = document.getElementById('root')
if (root === null) throw new Error('Missing #root')
createRoot(root).render(
  <StrictMode>
    <Home />
  </StrictMode>,
)
