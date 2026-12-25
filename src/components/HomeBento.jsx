import { ArrowRight, ArrowUpRight, Bell, CalendarDays, FileText, GitFork, GitPullRequest, Package, Rocket, Sparkles } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import Eyebrow from './Eyebrow'
import Lightning from './Lightning'
import './HomeBento.css'

const files = [
  { name: 'README.md', detail: 'Start with what the project does.', icon: FileText, tag: 'START HERE' },
  { name: 'CONTRIBUTING.md', detail: 'Learn the project’s contribution rules.', icon: GitPullRequest, tag: 'PROJECT RULES' },
  { name: 'package.json', detail: 'Check dependencies and available scripts.', icon: Package, tag: 'PROJECT SETUP' },
  { name: 'src/', detail: 'Find the main application code.', icon: FileText, tag: 'MAIN CODE' },
]

const notifications = [
  { title: 'New good first issue', detail: 'A welcoming task is ready to explore.', icon: Sparkles, tone: 'issue' },
  { title: 'Mentor reviewed your PR', detail: 'There is feedback waiting for you.', icon: GitPullRequest, tone: 'review' },
  { title: 'Your PR was merged 🎉', detail: 'Your contribution is now part of the project.', icon: Rocket, tone: 'merged' },
]

function FilesPreview() {
  const repeatedFiles = [...files, ...files]
  return <NavLink to="/repo-explainer" className="bento-card bento-files" aria-label="Open Repo Explainer to understand a repository">
    <header className="bento-card-heading"><span className="bento-icon"><FileText size={18} /></span><span className="bento-status bento-status-ready">REPO EXPLAINER</span></header>
    <h2>Understand any repo</h2>
    <p>See what each file does before you touch the code.</p>
    <div className="bento-files-window" aria-hidden="true"><div className="bento-files-track">{repeatedFiles.map((file, index) => { const Icon = file.icon; return <div className="bento-file-card" key={`${file.name}-${index}`}><span className="bento-file-icon"><Icon size={17} /></span><span className="bento-file-tag">{file.tag}</span><b>{file.name}</b><small>{file.detail}</small></div> })}</div></div>
    <span className="bento-card-link">Explore a repo <ArrowUpRight size={15} /></span>
  </NavLink>
}

function NotificationsPreview() {
  return <article className="bento-card bento-notifications">
    <header className="bento-card-heading"><span className="bento-icon"><Bell size={18} /></span><span className="bento-status">COMING SOON</span></header>
    <h2>Stay in the loop</h2>
    <p>Know when something needs your attention.</p>
    <div className="bento-notification-list" aria-label="Notification examples">{notifications.map((notice) => { const Icon = notice.icon; return <div className="bento-notification" key={notice.title}><span className={`bento-notice-icon ${notice.tone}`}><Icon size={15} /></span><span><b>{notice.title}</b><small>{notice.detail}</small></span><span className="bento-notice-dot" /></div> })}</div>
  </article>
}

function IntegrationsPreview() {
  return <article className="bento-card bento-integrations">
    <header className="bento-card-heading"><span className="bento-icon"><GitFork size={18} /></span><span className="bento-status bento-status-ready">AVAILABLE NOW</span></header>
    <h2>From repo to first PR</h2>
    <p>Connect GitHub and get started in one place.</p>
    <div className="bento-beam-map">
      <svg className="bento-beam-lines" viewBox="0 0 600 210" preserveAspectRatio="none" aria-hidden="true"><path d="M300 35 C370 35 385 105 485 105" /><path d="M300 105 C370 105 385 105 485 105" /><path d="M300 175 C370 175 385 105 485 105" /><circle className="bento-beam-pulse pulse-one" r="4"><animateMotion dur="2.8s" repeatCount="indefinite" path="M300 35 C370 35 385 105 485 105" /></circle><circle className="bento-beam-pulse pulse-two" r="4"><animateMotion dur="3.4s" repeatCount="indefinite" path="M300 105 C370 105 385 105 485 105" /></circle><circle className="bento-beam-pulse pulse-three" r="4"><animateMotion dur="3s" repeatCount="indefinite" path="M300 175 C370 175 385 105 485 105" /></circle></svg>
      <div className="bento-tool-nodes"><div><span className="bento-node-icon"><SearchIcon /></span><span>Issue Finder</span></div><div><span className="bento-node-icon"><FileText size={15} /></span><span>Repo Explainer</span></div><div><span className="bento-node-icon"><TerminalIcon /></span><span>Setup Checker</span></div></div>
      <div className="bento-repocompass-hub"><span className="bento-hub-logo"><RepoCompassMark /></span><b>RepoCompass</b></div>
    </div>
  </article>
}

function SearchIcon() { return <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.3" /><path d="m15.5 15.5 4.1 4.1" /></svg> }
function TerminalIcon() { return <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m7 9 3 3-3 3m5 0h5" /></svg> }
function RepoCompassMark() { return <svg viewBox="0 0 24 24" width="23" height="23" fill="none" aria-hidden="true"><path fill="currentColor" d="M12 22C6.477 22 2 17.523 2 12S6.477 2 12 2s10 4.477 10 10s-4.477 10-10 10m0-2a8 8 0 1 0 0-16a8 8 0 0 0 0 16m-5-8.5L16 8l-3.5 9.002L11 13z" /></svg> }

function TimelinePreview() {
  return <article className="bento-card bento-timeline">
    <header className="bento-card-heading"><span className="bento-icon"><CalendarDays size={18} /></span><span className="bento-status">COMING SOON</span></header>
    <h2>Program timeline</h2>
    <p>Never miss a contribution deadline.</p>
    <div className="bento-timeline-preview"><div className="bento-timeline-line" /><div><span className="bento-timeline-point" /><b>Start date</b><small>Program dates not connected</small></div><div><span className="bento-timeline-point" /><b>Mid-review</b><small>Program dates not connected</small></div><div><span className="bento-timeline-point" /><b>Final submission</b><small>Program dates not connected</small></div></div>
    <span className="bento-coming-note">Timeline view coming soon</span>
  </article>
}

export default function HomeBento() {
  return <main className="home-page bento-home">
    <div className="home-particle-background" aria-hidden="true"><Lightning color="#2f8a48" bolts={2} spread={0.6} branches={0.25} xOffset={0} angle={90} size={0.65} thickness={1} glow={1.35} intensity={0.72} speed={0.1} flicker={0.15} mouseInteraction mouseStrength={0.7} clickStrike intro fade={0.4} opacity={0.68} lightMode={false} className="home-lightning-canvas" /></div>
    <section className="bento-home-intro page-shell"><Eyebrow>YOUR FIRST CONTRIBUTION STARTS HERE</Eyebrow><h1>Find your way to your first merge</h1><p>Understand the project, find a welcoming issue, and take the next step with confidence.</p><NavLink to="/issue-finder" className="button-primary">Find an issue <ArrowRight size={17} /></NavLink></section>
    <section className="bento-home-grid page-shell" aria-label="How RepoCompass can help"><FilesPreview /><NotificationsPreview /><IntegrationsPreview /><TimelinePreview /></section>
  </main>
}
