import { useEffect, useRef, useState } from 'react'
import Eyebrow from './Eyebrow'
import BorderGlow from './BorderGlow'
import './RepoExplainer.css'

const API_VERSION = '2026-03-10'
const CACHE_TTL = 10 * 60 * 1000
const CACHE_PREFIX = 'repocompass.repo-explainer.v1:'

function parseRepositoryUrl(value) {
  let url
  try {
    url = new URL(value.trim())
  } catch {
    throw new Error('Paste a full GitHub repository URL, like https://github.com/owner/repo.')
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  const parts = url.pathname.split('/').filter(Boolean)
  if (url.protocol !== 'https:' || host !== 'github.com' || parts.length !== 2 || url.username || url.password) {
    throw new Error('Use a public GitHub repository URL in the form github.com/owner/repo.')
  }
  const owner = parts[0]
  const repo = parts[1].replace(/\.git$/i, '')
  if (!/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) {
    throw new Error('That repository URL does not look valid. Check the owner and repository name.')
  }
  return { owner, repo, fullName: `${owner}/${repo}`, url: `https://github.com/${owner}/${repo}` }
}

function cacheRead(key) {
  try {
    const data = JSON.parse(localStorage.getItem(CACHE_PREFIX + key) || 'null')
    return data?.savedAt && data?.repo ? data : null
  } catch {
    return null
  }
}

function cacheWrite(key, data) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ savedAt: Date.now(), repo: data }))
  } catch {
    // The page still works if browser storage is unavailable or full.
  }
}

function apiHeaders() {
  return { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': API_VERSION }
}

async function getJson(url) {
  let response
  try {
    response = await fetch(url, { headers: apiHeaders() })
  } catch {
    throw new Error('Could not connect to GitHub. Check your connection and try again.')
  }
  let payload
  try { payload = await response.json() } catch { payload = null }
  if (!response.ok) {
    if (response.status === 403 || response.status === 429) {
      const reset = Number(response.headers.get('x-ratelimit-reset'))
      const retry = Number(response.headers.get('retry-after'))
      const until = reset ? new Date(reset * 1000) : retry ? new Date(Date.now() + retry * 1000) : null
      const when = until && until > new Date() ? ` Try again after ${until.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : ' Try again in a few minutes.'
      throw Object.assign(new Error(`GitHub's API is rate limiting requests.${when}`), { rateLimited: true })
    }
    if (response.status === 404) throw Object.assign(new Error('Repository not found. Check the URL and make sure the repository is public.'), { status: 404 })
    throw new Error(payload?.message || `GitHub returned an error (${response.status}). Please try again.`)
  }
  return payload
}

async function getReadmeText(url) {
  const payload = await getJson(url)
  if (!payload.content || payload.encoding !== 'base64') return ''
  const bytes = Uint8Array.from(atob(payload.content.replace(/\s/g, '')), (char) => char.charCodeAt(0))
  return new TextDecoder('utf-8').decode(bytes)
}

function cleanMarkdown(text) {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^\s*<[^>]+>.*$/gm, '')
    .replace(/^\s*\[!?\[[^\]]*\]\([^)]*\)\]\([^)]*\)\s*$/gm, '')
    .replace(/^\s*\[!?\[[^\]]*\]\([^)]*\)\s*$/gm, '')
    .replace(/^\s*[-*_]{3,}\s*$/gm, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/[*_~#]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function readmeSummary(markdown) {
  if (!markdown) return ''
  const lines = markdown.replace(/\r/g, '').split('\n')
  let sectionStart = -1
  let firstHeading = -1
  for (let i = 0; i < lines.length; i += 1) {
    const heading = lines[i].match(/^#{1,6}\s+(.+?)\s*#*$/)?.[1]?.toLowerCase() || ''
    if (heading && firstHeading === -1) firstHeading = i
    if (/^(overview|introduction|about|summary|what is(?: this)?|getting started)\b/.test(heading)) {
      sectionStart = i + 1
      break
    }
  }
  const start = sectionStart >= 0 ? sectionStart : firstHeading >= 0 ? firstHeading + 1 : 0
  const section = []
  for (let i = start; i < lines.length; i += 1) {
    if (/^#{1,6}\s/.test(lines[i]) && section.length) break
    section.push(lines[i])
    if (sectionStart < 0 && section.join('\n').trim().length > 700) break
  }
  return cleanMarkdown(section.join(' ')).slice(0, 900)
}

const guessCopy = {
  src: 'Commonly holds application source. Start here to follow how the product is built.',
  app: 'Often contains route or screen entry points. Check the framework before assuming.',
  pages: 'Often maps files to pages or routes in web projects.',
  components: 'Usually reusable UI pieces used by multiple screens.',
  lib: 'Often shared helpers and integrations used by the rest of the app.',
  packages: 'May contain multiple workspace packages or separate modules.',
  public: 'Usually static files served as-is, such as images and icons.',
  scripts: 'Often contains maintenance, build, or development automation.',
  config: 'Usually project or tool configuration.',
  tests: 'Often contains automated checks for the project.',
  test: 'Often contains automated checks for the project.',
  docs: 'Usually project guides and reference material.',
  doc: 'Usually project guides and reference material.',
  examples: 'Often contains sample projects or usage demonstrations.',
  '.github': 'Usually contains GitHub workflows and contribution settings.',
  'package.json': 'Lists JavaScript dependencies and often includes commands under scripts.',
  'pyproject.toml': 'Python project configuration and dependency metadata often live here.',
  'cargo.toml': 'Rust package details and dependencies are declared here.',
  'go.mod': 'Declares a Go module and its dependencies.',
  'readme.md': 'The project introduction: what it does, how to run it, and where to learn more.',
}

function explainEntry(entry) {
  return guessCopy[entry.name.toLowerCase()] || ''
}

async function analyzeRepository(parsed) {
  const base = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`
  const [repo, languages, readme, rootContents] = await Promise.all([
    getJson(base),
    getJson(`${base}/languages`),
    getReadmeText(`${base}/readme`).catch((error) => error.status === 404 ? '' : Promise.reject(error)),
    getJson(`${base}/contents/`).catch((error) => error.status === 404 ? [] : Promise.reject(error)),
  ])
  if (repo.private) throw new Error('This repository is private. Repo Explainer can only open public repositories.')
  const root = Array.isArray(rootContents) ? rootContents : []
  const usefulFolders = ['src', 'app', 'packages', 'lib', 'components', 'pages', 'tests', 'test', 'docs', 'examples']
  const keyFolders = root.filter((entry) => entry.type === 'dir' && usefulFolders.includes(entry.name.toLowerCase()))
    .sort((a, b) => usefulFolders.indexOf(a.name.toLowerCase()) - usefulFolders.indexOf(b.name.toLowerCase())).slice(0, 5)
  const childResults = await Promise.all(keyFolders.map(async (folder) => {
    try {
      const contents = await getJson(`${base}/contents/${folder.path.split('/').map(encodeURIComponent).join('/')}`)
      return [folder.path, Array.isArray(contents) ? contents : []]
    } catch {
      return [folder.path, []]
    }
  }))
  const children = Object.fromEntries(childResults)
  const readmeEntry = root.find((entry) => entry.type === 'file' && /^readme(?:\.|$)/i.test(entry.name))
  return {
    fullName: repo.full_name,
    description: repo.description,
    branch: repo.default_branch,
    htmlUrl: repo.html_url,
    stars: repo.stargazers_count,
    openIssues: repo.open_issues_count,
    updatedAt: repo.updated_at,
    license: repo.license?.spdx_id || repo.license?.name || null,
    languages,
    summary: readmeSummary(readme),
    hasReadme: Boolean(readme),
    readmePath: readmeEntry?.path || null,
    root: root.filter((entry) => ['dir', 'file'].includes(entry.type)).slice(0, 45),
    children,
  }
}

function formatCount(value) {
  return new Intl.NumberFormat(undefined, { notation: value > 9999 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(value || 0)
}

function formatUpdated(value) {
  if (!value) return 'Unknown'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Unknown' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

function StartHere({ repo }) {
  const source = repo.root.find((entry) => entry.type === 'dir' && ['src', 'app', 'packages', 'lib'].includes(entry.name.toLowerCase()))
  const sourceChildren = source ? repo.children[source.path] || [] : []
  const entryPoint = sourceChildren.find((entry) => /^(main|index|app)\.(js|jsx|ts|tsx|py|go|rs)$/i.test(entry.name))
  const manifest = repo.root.find((entry) => entry.type === 'file' && /^(package\.json|pyproject\.toml|cargo\.toml|go\.mod|pom\.xml)$/i.test(entry.name))
  const recommendation = source
    ? { title: entryPoint ? `Start with ${entryPoint.path}` : `Start with ${source.path}/`, text: entryPoint ? 'This looks like a useful entry point. Read it, then follow its imports to see how the main parts connect.' : 'This folder is a good first stop. Look for the app entry point, then follow its imports to see how the main parts connect.', path: entryPoint?.path || source.path, type: entryPoint ? 'file' : 'dir' }
    : manifest
      ? { title: `Start with ${manifest.name}`, text: 'Its metadata can identify the project tools and commands. Then follow the source folders those commands use.', path: manifest.path, type: 'file' }
      : { title: 'Start with the README', text: 'Read the project overview and setup notes first, then follow links to the folders mentioned there.', path: 'README.md', type: 'file' }
  return <BorderGlow className="border-glow-shell glow-span"><section className="start-here-card"><div className="start-here-copy"><span>BEGINNER START</span><h2>{recommendation.title}</h2><p>{recommendation.text}</p></div><a href={`${repo.htmlUrl}/${recommendation.type === 'dir' ? 'tree' : 'blob'}/${encodeURIComponent(repo.branch)}/${recommendation.path.split('/').map(encodeURIComponent).join('/')}`} target="_blank" rel="noreferrer">Open recommendation</a></section></BorderGlow>
}

function TreeRow({ entry, entries, branch, repoUrl, depth = 0 }) {
  const [expanded, setExpanded] = useState(depth === 0 && entry.name.toLowerCase() === 'src')
  const isFolder = entry.type === 'dir'
  const explanation = explainEntry(entry)
  const href = `${repoUrl}/${isFolder ? 'tree' : 'blob'}/${encodeURIComponent(branch)}/${entry.path.split('/').map(encodeURIComponent).join('/')}`
  return <div className="tree-node">
    <div className={`tree-row ${depth === 1 ? 'tree-child' : ''} ${entry.name.toLowerCase() === 'src' ? 'tree-start' : ''}`}>
      {isFolder ? <button className="tree-expand" aria-label={`${expanded ? 'Collapse' : 'Expand'} ${entry.name}`} onClick={() => setExpanded((value) => !value)}>{expanded ? '-' : '+'}</button> : <span className="tree-expand-spacer" />}
      <span className="tree-kind">{isFolder ? 'DIR' : 'FILE'}</span>
      <a href={href} target="_blank" rel="noreferrer">{entry.name}</a>
      {['src', 'app'].includes(entry.name.toLowerCase()) && <span className="tree-beginner-tag">START HERE</span>}
      {explanation && <span className="tree-guess">{explanation}</span>}
    </div>
    {isFolder && expanded && entries?.length > 0 && <div className="tree-children">{entries.slice(0, 18).map((child) => <TreeRow key={child.path} entry={child} branch={branch} repoUrl={repoUrl} depth={depth + 1} />)}{entries.length > 18 && <span className="tree-more">+ {entries.length - 18} more items</span>}</div>}
    {isFolder && expanded && (!entries || entries.length === 0) && <div className="tree-children tree-no-children">Open this folder on GitHub to browse its contents.</div>}
  </div>
}

function RepoExplainer() {
  const requestSequence = useRef(0)
  const [url, setUrl] = useState('')
  const [repo, setRepo] = useState(null)
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [wasCached, setWasCached] = useState(false)

  useEffect(() => () => { requestSequence.current += 1 }, [])

  async function handleSubmit(event, force = false, inputValue = url) {
    event?.preventDefault()
    const requestId = ++requestSequence.current
    let parsed
    try { parsed = parseRepositoryUrl(inputValue) } catch (parseError) {
      setError(parseError.message)
      setStatus('error')
      return
    }
    const cacheKey = parsed.fullName.toLowerCase()
    const cached = cacheRead(cacheKey)
    if (!force && cached && Date.now() - cached.savedAt < CACHE_TTL) {
      setRepo(cached.repo)
      setWasCached(true)
      setError('')
      setStatus('ready')
      return
    }
    setRepo(cached?.repo || null)
    setWasCached(false)
    setError('')
    setStatus('loading')
    try {
      const data = await analyzeRepository(parsed)
      if (requestId !== requestSequence.current) return
      setRepo(data)
      cacheWrite(cacheKey, data)
      setStatus('ready')
    } catch (requestError) {
      if (requestId !== requestSequence.current) return
      setError(requestError.message || 'Something went wrong while reading this repository.')
      setStatus(cached?.repo ? 'ready' : 'error')
    }
  }

  const languageEntries = repo ? Object.entries(repo.languages).sort((a, b) => b[1] - a[1]) : []
  const totalBytes = languageEntries.reduce((total, [, bytes]) => total + bytes, 0)
  return <main className="page-shell tool-page repo-explainer-page">
    <div className="explainer-main">
      <Eyebrow>MAKE SENSE OF A REPO</Eyebrow>
      <div className="page-title-line"><span className="page-number">02</span><h1>Repo Explainer<span>.</span></h1></div>
      <p className="page-intro">Paste a public GitHub repository URL to get a quick orientation: what it?s about, what it?s built with, and where you might begin.</p>

      <BorderGlow className="border-glow-shell"><form className="repo-url-form" onSubmit={handleSubmit}>
        <label htmlFor="repo-url">PUBLIC GITHUB REPOSITORY</label>
        <div className="repo-url-input-wrap"><input id="repo-url" type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://github.com/owner/repo" autoComplete="url" required /><button type="submit" disabled={status === 'loading'}>{status === 'loading' ? 'Reading?' : repo ? 'Refresh map' : 'Explore repo'}</button></div>
        <div className="repo-form-hint-row"><span className="repo-form-hint">Public repositories only. No sign-in needed.</span><button type="button" className="sample-repo-button" onClick={() => { const sample = 'https://github.com/facebook/react'; setUrl(sample); handleSubmit(undefined, false, sample) }}>Try a sample: facebook/react</button></div>
      </form></BorderGlow>

      {status === 'loading' && <div className="explainer-loading" role="status"><div><b>Getting the lay of the land?</b><span>Reading the README, languages, and top-level folders.</span></div></div>}
      {error && <div className={`explainer-error ${repo ? 'explainer-warning' : ''}`} role="alert"><div><b>{repo ? 'Could not refresh this map' : 'Could not open that repository'}</b><p>{error}{repo ? ' Showing the saved overview instead.' : ''}</p></div><button onClick={(event) => handleSubmit(event, true)} type="button" disabled={status === 'loading'}>Retry</button></div>}

      {(status === 'ready' || status === 'loading') && repo && <div className="repo-explainer-results">
        <BorderGlow className="border-glow-shell glow-span"><header className="explained-repo-header"><div className="explained-repo-title"><div className="explained-repo-name"><h2>{repo.fullName}</h2><a href={repo.htmlUrl} target="_blank" rel="noreferrer">Open on GitHub</a></div><p>{repo.description || 'No short description added yet.'}</p></div><span className="repo-stars">{formatCount(repo.stars)} stars</span></header></BorderGlow>
        <BorderGlow className="border-glow-shell glow-span"><section className="repo-facts" aria-label="Repository facts"><div><span>DEFAULT BRANCH</span><b>{repo.branch}</b></div><div><span>LAST UPDATED</span><b>{formatUpdated(repo.updatedAt)}</b></div><div><span>OPEN ISSUES</span><b>{formatCount(repo.openIssues)}</b></div><div><span>LICENSE</span><b>{repo.license || 'Not listed'}</b></div></section></BorderGlow>
        {wasCached && <div className="explainer-cache"> Showing a saved map from the last 10 minutes.</div>}
        <StartHere repo={repo} />

        <BorderGlow className="border-glow-shell glow-span"><section className="reading-route" aria-label="Suggested reading order"><div className="reading-route-heading"><span>YOUR FIRST 10 MINUTES</span><h2>A useful order to explore</h2><p>Each step answers a different question. Follow the links as you go.</p></div><div className="reading-route-steps"><a href={repo.readmePath ? `${repo.htmlUrl}/blob/${encodeURIComponent(repo.branch)}/${repo.readmePath.split('/').map(encodeURIComponent).join('/')}` : repo.htmlUrl} target="_blank" rel="noreferrer"><i>01</i><span><b>Learn the purpose</b><small>Read the project overview and setup notes.</small></span></a><a href={repo.root.find((entry) => entry.type === 'file' && /^(package\.json|pyproject\.toml|cargo\.toml|go\.mod|pom\.xml)$/i.test(entry.name)) ? `${repo.htmlUrl}/blob/${encodeURIComponent(repo.branch)}/${repo.root.find((entry) => entry.type === 'file' && /^(package\.json|pyproject\.toml|cargo\.toml|go\.mod|pom\.xml)$/i.test(entry.name)).path.split('/').map(encodeURIComponent).join('/')}` : repo.htmlUrl} target="_blank" rel="noreferrer"><i>02</i><span><b>See how it runs</b><small>Check the project manifest for commands and dependencies.</small></span></a><a href={`${repo.htmlUrl}/tree/${encodeURIComponent(repo.branch)}${repo.root.find((entry) => entry.type === 'dir' && ['src', 'app', 'packages', 'lib'].includes(entry.name.toLowerCase())) ? `/${repo.root.find((entry) => entry.type === 'dir' && ['src', 'app', 'packages', 'lib'].includes(entry.name.toLowerCase())).path.split('/').map(encodeURIComponent).join('/')}` : ''}`} target="_blank" rel="noreferrer"><i>03</i><span><b>Trace one feature</b><small>Start at a source folder and follow one import or call.</small></span></a></div></section></BorderGlow>

        <BorderGlow className="border-glow-shell"><section className="explainer-section readme-section"><div className="explainer-section-heading"><div><span>FIRST, THE OVERVIEW</span><h2>From the README</h2></div></div>{repo.summary ? <p className="readme-summary">{repo.summary}</p> : <p className="readme-missing">No README overview was available. The project may use another guide or a different README format.</p>}{repo.readmePath && <a className="readme-link" href={`${repo.htmlUrl}/blob/${encodeURIComponent(repo.branch)}/${repo.readmePath.split('/').map(encodeURIComponent).join('/')}`} target="_blank" rel="noreferrer">Read the full README </a>}</section></BorderGlow>

        <BorderGlow className="border-glow-shell"><section className="explainer-section language-section"><div className="explainer-section-heading"><div><span>WHAT IT?S BUILT WITH</span><h2>Main languages</h2></div></div>{languageEntries.length ? <><div className="language-bar">{languageEntries.map(([name, bytes], index) => <span key={name} title={`${name}: ${Math.round((bytes / totalBytes) * 100)}%`} style={{ width: `${Math.max(2, (bytes / totalBytes) * 100)}%`, background: ['#668267', '#bda16d', '#768da3', '#a97d6c', '#93937a'][index % 5] }} />)}</div><div className="language-legend">{languageEntries.slice(0, 7).map(([name, bytes], index) => <span key={name}><i style={{ background: ['#668267', '#bda16d', '#768da3', '#a97d6c', '#93937a'][index % 5] }} />{name}<small>{Math.round((bytes / totalBytes) * 100)}%</small></span>)}</div></> : <p className="readme-missing">GitHub did not report language totals for this repository.</p>}</section></BorderGlow>

        <BorderGlow className="border-glow-shell glow-span"><section className="explainer-section tree-section"><div className="explainer-section-heading"><div><span>A QUICK LOOK AROUND</span><h2>How the files fit together</h2></div><span className="tree-guess-notice">Common patterns, verify in code</span></div><div className="structure-intro">The tree shows the first level of the repository. Expand a folder to inspect it; use the notes as signposts, not guarantees.</div><div className="tree-root"><span className="tree-root-mark">{repo.fullName}</span><span className="tree-branch-mark">{repo.branch}</span></div>{repo.root.length ? <div className="repo-tree">{repo.root.map((entry) => <TreeRow key={entry.path} entry={entry} entries={repo.children[entry.path]} branch={repo.branch} repoUrl={repo.htmlUrl} />)}</div> : <p className="readme-missing">No top-level files were returned.</p>}</section></BorderGlow>

        <BorderGlow className="border-glow-shell glow-span"><div className="explainer-caveat"><p>Folder notes are common conventions, not facts about this specific project. Use the README and nearby code to confirm what each part does.</p></div></BorderGlow>
      </div>}

      {status === 'idle' && <BorderGlow className="border-glow-shell glow-span"><div className="explainer-empty"><h2>Every repository has a shape.</h2><p>Paste a repo URL above and we?ll sketch out the basics so you can find your bearings.</p><div className="explainer-empty-steps"><span><i>01</i> See the project overview</span><span><i>02</i> Find the main languages</span><span><i>03</i> Pick a first folder to explore</span></div></div></BorderGlow>}
    </div>

  </main>
}

export default RepoExplainer
