import { Component, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import './dark-theme.css'

class RootErrorBoundary extends Component {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    console.error('RepoCompass hit a render error.', error, info.componentStack)
  }

  render() {
    if (this.state.hasError) {
      return <main className="root-error" role="alert"><span>REPOCOMPASS</span><h1>This page hit a problem.</h1><p>Reload the page to try again. If the issue keeps happening, try another RepoCompass tool.</p><button type="button" onClick={() => window.location.reload()}>Reload page</button></main>
    }
    return this.props.children
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RootErrorBoundary><App /></RootErrorBoundary>
  </StrictMode>,
)
