import { useEffect, useRef, useState } from 'react'
import { BrowserRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { ArrowRight, Menu, Moon, Sun, X } from 'lucide-react'
import IssueFinder from './components/IssueFinder'
import RepoExplainer from './components/RepoExplainer'
import SetupChecker from './components/SetupChecker'
import Eyebrow from './components/Eyebrow'
import Plasma from './components/Plasma'
import VariableFontCursorProximity from './components/ui/VariableFontCursorProximity'
import HomeBento from './components/HomeBento'

const links = [
  { to: '/issue-finder', label: 'Issue Finder', number: '01' },
  { to: '/repo-explainer', label: 'Repo Explainer', number: '02' },
  { to: '/setup-checker', label: 'Setup Checker', number: '03' },
]

function Brand() {
  return <NavLink to="/" className="brand" aria-label="RepoCompass home"><span className="brand-mark"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 22C6.477 22 2 17.523 2 12S6.477 2 12 2s10 4.477 10 10s-4.477 10-10 10m0-2a8 8 0 1 0 0-16a8 8 0 0 0 0 16m-5-8.5L16 8l-3.5 9.002L11 13z" /></svg></span><span>repo<span className="brand-light">compass</span></span></NavLink>
}

function Header({ theme, onToggleTheme }) {
  const [open, setOpen] = useState(false)
  const navRef = useRef(null)
  return <header className="topbar"><div className="nav-wrap"><Brand /><nav ref={navRef} className={`nav-links ${open ? 'is-open' : ''}`} aria-label="Main navigation">
    {links.map(({ to, label }) => <VariableFontCursorProximity key={to} as={NavLink} to={to} onClick={() => setOpen(false)} className="nav-link" containerRef={navRef} radius={60} falloff="exponential" fromFontVariationSettings="'wght' 420" toFontVariationSettings="'wght' 760">{label}</VariableFontCursorProximity>)}
  </nav><div className="nav-actions"><button className="theme-toggle" type="button" onClick={onToggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button><button className="menu-toggle" aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X size={21} /> : <Menu size={21} />}</button></div></div></header>
}

function Footer() {
  const { pathname } = useLocation()
  if (['/issue-finder', '/repo-explainer', '/setup-checker'].includes(pathname)) return null
  return <footer className="footer page-shell"><Brand /><span>For the curious, the kind, and the just-getting-started.</span><span className="footer-year">OPEN SOURCE IS FOR EVERYONE <span>✳</span></span></footer>
}

function ToolPageBackground() {
  const { pathname } = useLocation()
  if (pathname === '/') return null
  return <div className="tool-page-plasma-background" aria-hidden="true"><Plasma color="#01d77c" speed={0.42} direction="forward" scale={1} twist={0.95} softness={0.4} shine={0.15} mouseInteractive wave={0.65} brightness={0.72} grain={0.035} quality={0.55} fade={0.12} opacity={0.42} intro lightMode={false} /></div>
}

function NotFound() {
  return <main className="page-shell tool-page"><div className="tool-page-main"><Eyebrow>NOT ON THIS MAP</Eyebrow><div className="page-title-line"><h1>Page not found<span>.</span></h1></div><p className="page-intro">That address doesn’t point to a RepoCompass page.</p><NavLink to="/" className="button-primary">Back to RepoCompass <ArrowRight size={16} /></NavLink></div></main>
}

function getInitialTheme() {
  try { return localStorage.getItem('repocompass-theme') === 'dark' ? 'dark' : 'light' } catch { return 'light' }
}

function App() {
  const [theme, setTheme] = useState(getInitialTheme)
  useEffect(() => {
    try { localStorage.setItem('repocompass-theme', theme) } catch { /* The visual theme still works when storage is unavailable. */ }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#111612' : '#f7f7f2')
  }, [theme])
  return <BrowserRouter><div className={`app ${theme === 'dark' ? 'theme-dark' : ''}`}><ToolPageBackground /><Header theme={theme} onToggleTheme={() => setTheme(current => current === 'dark' ? 'light' : 'dark')} /><Routes><Route path="/" element={<HomeBento />} /><Route path="/issue-finder" element={<IssueFinder />} /><Route path="/repo-explainer" element={<RepoExplainer />} /><Route path="/setup-checker" element={<SetupChecker />} /><Route path="*" element={<NotFound />} /></Routes><Footer /></div></BrowserRouter>
}

export default App
