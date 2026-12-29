import './browserApiStub'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import CommandPalette from './components/CommandPalette'
import TooltipLayer from './components/TooltipLayer'
import './styles/global.css'

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user">
        <ErrorBoundary>
          <App />
          <CommandPalette />
        </ErrorBoundary>
        {/* Outside the boundary: tooltips keep working on its fallback screen. */}
        <TooltipLayer />
      </MotionConfig>
    </LazyMotion>
  </React.StrictMode>
)
