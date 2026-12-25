import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, Download, GitFork, RefreshCw } from 'lucide-react'
import Eyebrow from './Eyebrow'
import BorderGlow from './BorderGlow'
import './SetupChecker.css'

function parseRepositoryUrl(value) {
  let url
  try { url = new URL(value.trim()) } catch {
    throw new Error('Paste a GitHub repository URL, such as https://github.com/owner/repo.')
  }
  const parts = url.pathname.split('/').filter(Boolean)
  if (url.protocol !== 'https:' || url.hostname.toLowerCase().replace(/^www\./, '') !== 'github.com' || parts.length !== 2 || url.username || url.password) {
    throw new Error('Use a public GitHub repository URL in the form github.com/owner/repo.')
  }
  const [owner, repository] = parts
  const repo = repository.replace(/\.git$/i, '')
  if (!/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) throw new Error('Check the repository owner and name in that URL.')
  return { owner, repo }
}

function SetupChecker() {
  const [config, setConfig] = useState(null)
  const [configStatus, setConfigStatus] = useState('loading')
  const [configError, setConfigError] = useState('')
  const [repoUrl, setRepoUrl] = useState('')
  const [repo, setRepo] = useState(null)
  const [repoStatus, setRepoStatus] = useState('idle')
  const [repoError, setRepoError] = useState('')
  const requestSequence = useRef(0)

  const loadConfig = useCallback(async () => {
    try {
      const response = await fetch('/setup-requirements.json', { cache: 'no-cache' })
      if (!response.ok) throw new Error(`Could not read the requirements file (${response.status}).`)
      const nextConfig = await response.json()
      if (!nextConfig.common_tool || !Array.isArray(nextConfig.language_tools)) throw new Error('The requirements file is missing its language tool map.')
      setConfig(nextConfig)
      setConfigStatus('ready')
      setConfigError('')
    } catch (error) {
      setConfigError(error.message || 'Could not load the requirements file.')
      setConfigStatus('error')
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    Promise.resolve().then(() => { if (!cancelled) loadConfig() })
    return () => { cancelled = true; requestSequence.current += 1 }
  }, [loadConfig])

  const matchedRules = useMemo(() => {
    if (!config || !repo) return []
    return config.language_tools.filter((rule) => rule.languages.some((language) => repo.languages.includes(language)))
  }, [config, repo])
  const selectedTools = useMemo(() => {
    if (!config || !repo) return []
    const tools = new Map([[config.common_tool.name, config.common_tool]])
    matchedRules.forEach((rule) => tools.set(rule.tool.name, rule.tool))
    return [...tools.values()]
  }, [config, matchedRules, repo])
  const knownLanguages = useMemo(() => new Set(config?.language_tools.flatMap((rule) => rule.languages) || []), [config])

  async function inspectRepository(event) {
    event.preventDefault()
    const requestId = ++requestSequence.current
    setRepoError('')
    setRepo(null)
    let parsed
    try { parsed = parseRepositoryUrl(repoUrl) } catch (error) {
      setRepoError(error.message)
      setRepoStatus('error')
      return
    }

    setRepoStatus('loading')
    try {
      const response = await fetch(`https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/languages`, {
        headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2026-03-10' },
      })
      const payload = await response.json().catch(() => ({}))
      if (requestId !== requestSequence.current) return
      if (!response.ok) {
        if (response.status === 404) throw new Error('Repository not found. Check the URL and make sure it is public.')
        if (response.status === 403 || response.status === 429) throw new Error('GitHub is rate limiting requests. Wait a little, then try again.')
        throw new Error(payload.message || `GitHub returned an error (${response.status}).`)
      }
      const languages = Object.entries(payload)
        .filter(([, bytes]) => Number(bytes) > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([language]) => language)
      setRepo({ fullName: `${parsed.owner}/${parsed.repo}`, languages })
      setRepoStatus('ready')
    } catch (error) {
      if (requestId !== requestSequence.current) return
      setRepoError(error.message || 'Could not read languages from GitHub.')
      setRepoStatus('error')
    }
  }

  function downloadRequirements() {
    if (!repo || selectedTools.length === 0) return
    const requirements = {
      title: `RepoCompass requirements for ${repo.fullName}`,
      note: 'Check the repository README and version files for project-specific requirements.',
      tools: selectedTools,
    }
    const blob = new Blob([JSON.stringify(requirements, null, 2)], { type: 'application/json' })
    const downloadUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = 'setup-requirements.json'
    link.style.display = 'none'
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
  }

  return <main className="page-shell tool-page setup-checker-page">
    <div className="setup-main">
      <Eyebrow>GET READY TO BUILD</Eyebrow>
      <div className="page-title-line"><span className="page-number">03</span><h1>Setup Checker<span>.</span></h1></div>
      <p className="page-intro">Paste a public GitHub repository to see its detected languages, matching tool versions, and official download pages. Then download a read-only checker config for that project.</p>

      <BorderGlow className="border-glow-shell"><section className="setup-download-card"><div className="setup-download-top"><div><span>LOCAL CHECK — RUNS ON YOUR COMPUTER</span><h2>Check only what this project needs.</h2></div></div><p>The script reads version output only. It does not install tools, change settings, or send computer details to a website.</p><div className="setup-download-actions"><a className="button-primary" href="/setup_checker.py" download="setup_checker.py"><Download size={16} /> Download Python script</a><button className="setup-config-download" type="button" onClick={downloadRequirements} disabled={!repo || selectedTools.length === 0}><Download size={15} /> Download this repo’s config</button></div><div className="download-pair-note">After checking a repository, download its config too. Keep both files in the same folder.</div></section></BorderGlow>

      <BorderGlow className="border-glow-shell"><section className="setup-repository-section"><label htmlFor="setup-repo-url">PUBLIC GITHUB REPOSITORY</label><form className="setup-repository-form" onSubmit={inspectRepository}><div className="setup-repository-input-wrap"><GitFork size={18} aria-hidden="true" /><input id="setup-repo-url" type="url" value={repoUrl} onChange={(event) => setRepoUrl(event.target.value)} placeholder="https://github.com/owner/repo" autoComplete="url" required /><button type="submit" disabled={repoStatus === 'loading' || configStatus !== 'ready'}>{repoStatus === 'loading' ? <><RefreshCw size={15} className="spin" /> Checking</> : <>Find project languages <ArrowRight size={15} /></>}</button></div><p>Uses GitHub’s public API. Only languages GitHub reports for this repository are shown.</p></form>{configStatus === 'error' && <div className="setup-config-error" role="alert"><span>{configError}</span><button type="button" onClick={() => { setConfigStatus('loading'); loadConfig() }}>Try again</button></div>}{repoError && <div className="setup-config-error" role="alert">{repoError}</div>}</section></BorderGlow>

      <BorderGlow className="border-glow-shell"><section className="setup-requirements-section"><div className="setup-section-heading"><div><Eyebrow>PROJECT-SPECIFIC BASELINES</Eyebrow><h2>Minimum versions</h2></div><span className="config-chip">{repo ? repo.fullName : 'Waiting for a repository'}</span></div>
        {configStatus === 'loading' && <div className="setup-config-state">Loading the supported language map…</div>}
        {configStatus === 'ready' && repoStatus === 'idle' && <div className="setup-config-state">Paste a public GitHub repository URL above to see only its detected languages and matching tools.</div>}
        {repoStatus === 'loading' && <div className="setup-config-state" role="status">Reading language data from GitHub…</div>}
        {repoStatus === 'ready' && repo && <>
          <p className="setup-config-note">GitHub reports these languages by source bytes. Repository README files and pinned tool versions take priority over these starter baselines.</p>
          {repo.languages.length > 0 ? <div className="setup-language-tags" aria-label="Languages detected in repository">{repo.languages.map((language) => <span key={language} className={knownLanguages.has(language) ? '' : 'is-unmapped'}>{language}{!knownLanguages.has(language) && <small>No runtime baseline</small>}</span>)}</div> : <p className="setup-config-state">GitHub did not report language data for this repository.</p>}
          {selectedTools.length > 0 && <div className="requirements-list">{selectedTools.map((tool) => <article className="requirement-row" key={tool.name}><div className="requirement-tool"><span className="requirement-name">{tool.name}</span><span className="requirement-version">{tool.minimum_version}+</span></div><p>{tool.fix}</p><a className="requirement-download" href={tool.download_url} target="_blank" rel="noreferrer">Official download page <ArrowUpRight size={14} /></a></article>)}</div>}
          {repo.languages.length > 0 && selectedTools.length === 1 && <div className="setup-config-state">No supported language runtime was detected. Git is listed because it is commonly needed to work with repositories.</div>}
        </>}
      </section></BorderGlow>

      <BorderGlow className="border-glow-shell"><section className="setup-steps-section"><div className="setup-section-heading"><div><Eyebrow>HOW TO RUN IT</Eyebrow><h2>Four small steps.</h2></div></div><ol className="setup-steps"><li><span>01</span><div><b>Paste a public GitHub URL.</b><p>Setup Checker reads the language list from GitHub and shows matching tools only.</p></div></li><li><span>02</span><div><b>Download both files.</b><p>Download the Python checker and the config generated for this repository. Save them together.</p></div></li><li><span>03</span><div><b>Open a terminal in that folder.</b><p>On Windows, open PowerShell in the folder from File Explorer. On macOS or Linux, use <code>cd</code> in Terminal.</p></div></li><li><span>04</span><div><b>Run the script.</b><p className="setup-command"><code>python setup_checker.py</code><span>Windows alternative: <code>py setup_checker.py</code></span></p></div></li></ol></section></BorderGlow>
    </div>
  </main>
}

export default SetupChecker
