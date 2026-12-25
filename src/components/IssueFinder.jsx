import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, ArrowDown, ArrowRight, ArrowUpRight, Clock3, ExternalLink, GitFork, RefreshCw, Search, ShieldAlert, X } from 'lucide-react'
import repositories from '../config/repositories'
import Eyebrow from './Eyebrow'
import BorderGlow from './BorderGlow'
import './IssueFinder.css'

const CACHE_KEY = 'repocompass.issue-finder.v3'
const CACHE_TTL = 10 * 60 * 1000
const API_VERSION = '2026-03-10'
const REPO_CACHE_PREFIX = 'repocompass.issue-finder.repo.v2:'

function parseRepositoryUrl(value) {
  let parsed
  try { parsed = new URL(value.trim()) } catch {
    throw new Error('Paste a GitHub repository URL, such as https://github.com/owner/repo.')
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '')
  const parts = parsed.pathname.split('/').filter(Boolean)
  if (parsed.protocol !== 'https:' || host !== 'github.com' || parts.length !== 2) {
    throw new Error('Use a public GitHub repository URL in the form github.com/owner/repo.')
  }
  const owner = parts[0]
  const repo = parts[1].replace(/\.git$/i, '')
  if (!/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) {
    throw new Error('Check the repository owner and name in that URL.')
  }
  return { owner, repo }
}

function readRepoCache(fullName) {
  try {
    return JSON.parse(localStorage.getItem(`${REPO_CACHE_PREFIX}${fullName.toLowerCase()}`) || 'null')
  } catch {
    return null
  }
}

function writeRepoCache(fullName, issues, repository) {
  try {
    localStorage.setItem(`${REPO_CACHE_PREFIX}${fullName.toLowerCase()}`, JSON.stringify({ savedAt: Date.now(), issues, repository }))
  } catch {
    // The search still works when browser storage is unavailable or full.
  }
}

function readCache() {
  try {
    const value = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null')
    return value && Array.isArray(value.issues) ? value : null
  } catch {
    return null
  }
}

function writeCache(issues) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), issues }))
  } catch {
    // The finder still works if browser storage is unavailable or full.
  }
}

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function rateLimitMessage(response, payload) {
  const resetAt = Number(response.headers.get('x-ratelimit-reset'))
  const retryAfter = Number(response.headers.get('retry-after'))
  const waitUntil = resetAt ? new Date(resetAt * 1000) : retryAfter ? new Date(Date.now() + retryAfter * 1000) : null
  const time = waitUntil && waitUntil > new Date()
    ? ` Try again after ${waitUntil.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`
    : ' Please wait a few minutes before trying again.'
  const detail = typeof payload?.message === 'string' ? payload.message : ''
  return `GitHub is limiting issue searches right now.${time}${detail && !/rate limit/i.test(detail) ? ` ${detail}` : ''}`
}

async function fetchRepositoryIssues(repository) {
  const configuredRepository = repositories.find((item) => item.fullName.toLowerCase() === repository.fullName.toLowerCase())
  const excludedIssueNumbers = repository.excludeIssueNumbers || configuredRepository?.excludeIssueNumbers || []
  const query = `is:issue is:open label:"good first issue" no:assignee repo:${repository.fullName}`
  const url = new URL('https://api.github.com/search/issues')
  url.searchParams.set('q', query)
  url.searchParams.set('per_page', '100')
  url.searchParams.set('sort', 'created')
  url.searchParams.set('order', 'desc')

  let response
  try {
    response = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': API_VERSION,
      },
    })
  } catch {
    throw new Error('Could not connect to GitHub. Check your connection and try again.')
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  if (!response.ok) {
    if (response.status === 403 || response.status === 429) {
      throw Object.assign(new Error(rateLimitMessage(response, payload)), { rateLimited: true })
    }
    throw new Error(payload?.message || `GitHub returned an error (${response.status}). Please try again.`)
  }

  return (payload?.items || [])
    // Search can include pull requests, which GitHub also models as issues.
    .filter((issue) => !issue.pull_request && issue.state === 'open' && (issue.assignees?.length ?? 0) === 0)
    .filter((issue) => issue.labels?.some((label) => label.name.toLowerCase() === 'good first issue'))
    .filter((issue) => !excludedIssueNumbers.includes(issue.number))
    .map((issue) => ({ ...issue, language: repository.language, repository: repository.fullName }))
}

async function fetchRepositoryDetails(owner, repo) {
  let response
  try {
    response = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': API_VERSION,
      },
    })
  } catch {
    throw new Error('Could not connect to GitHub. Check your connection and try again.')
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 404) throw new Error('Repository not found. Check that the URL is correct and the repository is public.')
    if (response.status === 403 || response.status === 429) throw Object.assign(new Error('GitHub is temporarily rate limiting requests. Wait a little, then try again.'), { rateLimited: true })
    throw new Error(data.message || `GitHub returned an error (${response.status}).`)
  }
  return data
}

async function loadIssues(onProgress) {
  const found = []
  const failures = []
  for (let index = 0; index < repositories.length; index += 1) {
    onProgress(index + 1, repositories.length)
    try {
      found.push(...await fetchRepositoryIssues(repositories[index]))
    } catch (error) {
      // A rate limit applies to the search resource, so stop before spending more calls.
      if (error.rateLimited) throw Object.assign(error, { partialIssues: found })
      failures.push(`${repositories[index].fullName}: ${error.message}`)
    }
    if (index < repositories.length - 1) await wait(150)
  }
  if (failures.length) {
    throw Object.assign(new Error(`Some repositories could not be checked. ${failures.join(' ')}`), { partialIssues: found })
  }
  return found
}

function issueAge(dateString, referenceTime) {
  const createdAt = Date.parse(dateString)
  const days = Math.max(0, Math.floor(((referenceTime || createdAt) - createdAt) / 86_400_000))
  if (days === 0) return 'today'
  if (days === 1) return '1 day ago'
  if (days < 30) return `${days} days ago`
  const months = Math.floor(days / 30)
  if (months < 12) return `${months} ${months === 1 ? 'month' : 'months'} ago`
  const years = Math.floor(days / 365)
  return `${years} ${years === 1 ? 'year' : 'years'} ago`
}

function IssueCard({ issue, referenceTime }) {
  const labels = issue.labels.filter((label) => label.name.toLowerCase() !== 'good first issue').slice(0, 3)
  return <BorderGlow className="border-glow-shell"><article className="issue-card">
    <div className="issue-card-main">
      <div className="issue-repo"><span className="issue-repo-mark">⌘</span>{issue.repository}<span className="issue-number">#{issue.number}</span></div>
      <a className="issue-title" href={issue.html_url} target="_blank" rel="noreferrer">{issue.title}<ArrowUpRight size={15} /></a>
      <div className="issue-labels"><span className="issue-label beginner-label">good first issue</span>{labels.map((label) => <span className="issue-label" key={label.id ?? label.name}>{label.name}</span>)}</div>
    </div>
    <div className="issue-card-meta"><span className="issue-language"><span />{issue.language}</span><span className="issue-age"><Clock3 size={13} />{issueAge(issue.created_at, referenceTime)}</span><a className="issue-open-link" href={issue.html_url} target="_blank" rel="noreferrer" aria-label={`Open ${issue.title} on GitHub`}><ExternalLink size={15} /></a></div>
  </article></BorderGlow>
}

function IssueFinder() {
  const cached = useMemo(() => readCache(), [])
  const requestSequence = useRef(0)
  const [issues, setIssues] = useState(cached?.issues || [])
  const [language, setLanguage] = useState('All languages')
  const [status, setStatus] = useState(cached ? 'ready' : 'loading')
  const [error, setError] = useState('')
  const [errorIsRepoSearch, setErrorIsRepoSearch] = useState(false)
  const [repositoryUrl, setRepositoryUrl] = useState('')
  const [activeRepo, setActiveRepo] = useState(null)
  const [repoLoading, setRepoLoading] = useState(false)
  const [progress, setProgress] = useState({ current: 0, total: repositories.length })
  const [refreshId, setRefreshId] = useState(0)
  const [lastUpdated, setLastUpdated] = useState(cached?.savedAt || null)
  const [usedCache, setUsedCache] = useState(false)

  const refresh = useCallback(async () => {
    await Promise.resolve()
    const requestId = ++requestSequence.current
    const currentCache = readCache()
    if (currentCache && Date.now() - currentCache.savedAt < CACHE_TTL && refreshId === 0) {
      return
    }

    try {
      const nextIssues = await loadIssues((current, total) => setProgress({ current, total }))
      if (requestId !== requestSequence.current) return
      setIssues(nextIssues)
      setActiveRepo(null)
      setLastUpdated(Date.now())
      setUsedCache(false)
      writeCache(nextIssues)
      setStatus('ready')
    } catch (requestError) {
      if (requestId !== requestSequence.current) return
      if (requestError.partialIssues?.length) {
        setIssues(requestError.partialIssues)
        writeCache(requestError.partialIssues)
      }
      setError(requestError.message || 'Something went wrong while loading issues.')
      setStatus(requestError.partialIssues?.length || readCache()?.issues?.length ? 'ready' : 'error')
    }
  }, [refreshId])

  function refreshIssues() {
    setError('')
    setErrorIsRepoSearch(false)
    setStatus('loading')
    setUsedCache(false)
    setRefreshId((id) => id + 1)
  }

  async function searchRepository(event, inputValue = repositoryUrl, force = false) {
    event?.preventDefault()
    let parsed
    try {
      parsed = parseRepositoryUrl(inputValue)
    } catch (parseError) {
      requestSequence.current += 1
      setRepoLoading(false)
      setError(parseError.message)
      setErrorIsRepoSearch(true)
      setStatus(issues.length ? 'ready' : 'error')
      return
    }

    const requestId = ++requestSequence.current
    const fullName = `${parsed.owner}/${parsed.repo}`
    const repoCache = readRepoCache(fullName)
    const previousIssues = issues
    setRepositoryUrl(inputValue)
    setLanguage('All languages')
    setError('')
    setErrorIsRepoSearch(false)

    if (!force && repoCache?.repository && Array.isArray(repoCache.issues) && Date.now() - repoCache.savedAt < CACHE_TTL) {
      setActiveRepo(repoCache.repository)
      setIssues(repoCache.issues)
      setLastUpdated(repoCache.savedAt)
      setUsedCache(true)
      setRepoLoading(false)
      setStatus('ready')
      return
    }

    setRepoLoading(true)
    setUsedCache(false)
    setStatus('loading')
    try {
      const details = await fetchRepositoryDetails(parsed.owner, parsed.repo)
      const repository = {
        fullName: details.full_name,
        language: details.language || 'Unknown',
        htmlUrl: details.html_url,
      }
      const results = await fetchRepositoryIssues(repository)
      if (requestId !== requestSequence.current) return
      setActiveRepo(repository)
      setIssues(results)
      setLastUpdated(Date.now())
      setStatus('ready')
      setErrorIsRepoSearch(false)
      writeRepoCache(repository.fullName, results, repository)
    } catch (requestError) {
      if (requestId !== requestSequence.current) return
      setError(requestError.message || 'Could not load issues from that repository.')
      setErrorIsRepoSearch(true)
      setStatus(previousIssues.length ? 'ready' : 'error')
    } finally {
      if (requestId === requestSequence.current) setRepoLoading(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    Promise.resolve().then(() => { if (!cancelled) refresh() })
    return () => { cancelled = true }
  }, [refresh])

  const languages = useMemo(() => ['All languages', ...new Set(activeRepo ? [activeRepo.language] : repositories.map((repository) => repository.language))], [activeRepo])
  const visibleIssues = useMemo(() => {
    const filtered = language === 'All languages' ? issues : issues.filter((issue) => issue.language === language)
    return [...filtered].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  }, [issues, language])
  const countLabel = status === 'loading' && issues.length === 0 ? 'Finding issues…' : `${visibleIssues.length} ${visibleIssues.length === 1 ? 'issue' : 'issues'}${activeRepo ? ` in ${activeRepo.fullName}` : language === 'All languages' ? '' : ` in ${language}`}`

  function clearRepositorySearch() {
    requestSequence.current += 1
    setActiveRepo(null)
    setRepositoryUrl('')
    setIssues([])
    setLanguage('All languages')
    setLastUpdated(null)
    setUsedCache(false)
    setError('')
    setErrorIsRepoSearch(false)
    setStatus('loading')
    setRefreshId((id) => id + 1)
  }

  return <main className="page-shell tool-page issue-finder-page">
    <div className="issue-finder-main">
      <Eyebrow>FIND A PLACE TO START</Eyebrow>
      <div className="page-title-line"><span className="page-number">01</span><h1>Issue Finder<span>.</span></h1></div>
      <p className="page-intro">A friendly issue is a good place to begin. Browse open, unassigned “good first issue”s from a handful of welcoming projects.</p>

      <section className="repo-search-panel" aria-labelledby="repo-search-title">
        <form className="repo-search-form" onSubmit={(event) => searchRepository(event)}>
          <label htmlFor="issue-repo-url" id="repo-search-title">SEARCH A REPOSITORY</label>
          <div className="repo-search-input-wrap"><GitFork size={19} /><input id="issue-repo-url" type="url" value={repositoryUrl} onChange={(event) => setRepositoryUrl(event.target.value)} placeholder="https://github.com/owner/repo" autoComplete="url" required />{repositoryUrl && <button type="button" className="repo-search-clear" aria-label="Clear repository URL" title="Clear URL" onClick={() => { setRepositoryUrl(''); if (errorIsRepoSearch) setError('') }}><X size={17} /></button>}<button type="submit" disabled={repoLoading}>{repoLoading ? <><RefreshCw size={15} className="spin" /> Searching</> : <>Find first issues <ArrowRight size={15} /></>}</button></div>
          <div className="repo-search-help"><span>Paste a public GitHub repository URL to search only that project.</span><button type="button" onClick={() => searchRepository(undefined, 'https://github.com/react/react')}>Try react/react <ArrowRight size={12} /></button></div>
        </form>
        <div className="repo-search-privacy"><ShieldAlert size={15} /><span>Uses GitHub’s public REST API. No AI agent API, sign-in, or token is required.</span></div>
      </section>

      {activeRepo && <div className="repo-scope-banner"><span className="repo-scope-icon"><GitFork size={16} /></span><span>Showing good first issues in <b>{activeRepo.fullName}</b></span><a href={activeRepo.htmlUrl} target="_blank" rel="noreferrer">Open repository <ArrowUpRight size={13} /></a><button type="button" onClick={clearRepositorySearch}><X size={14} /> Browse starter repos</button></div>}

      <section className="finder-controls" aria-label="Filter issues">
        {!activeRepo && <label className="language-filter"><span>PROGRAMMING LANGUAGE</span><select value={language} onChange={(event) => setLanguage(event.target.value)}>{languages.map((item) => <option key={item}>{item}</option>)}</select><ArrowDown size={14} /></label>}
        <div className="finder-summary"><span className="finder-count">{countLabel}</span>{lastUpdated && <span className="updated-time">Updated {new Date(lastUpdated).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>}<button className="refresh-button" onClick={() => activeRepo ? searchRepository(undefined, repositoryUrl, true) : refreshIssues()} disabled={status === 'loading' || repoLoading} aria-label="Refresh issues"><RefreshCw size={14} className={status === 'loading' || repoLoading ? 'spin' : ''} /></button></div>
      </section>

      {status === 'loading' && issues.length === 0 && <div className="finder-loading" role="status"><div className="loading-spinner"><RefreshCw size={19} /></div><div><b>Looking for a good place to begin…</b><p>Checking project repositories with GitHub. This can take a few seconds.</p><div className="progress-track"><span style={{ width: `${(progress.current / Math.max(progress.total, 1)) * 100}%` }} /></div><small>Repository {progress.current} of {progress.total}</small></div></div>}

      {error && <div className={`finder-alert ${issues.length ? 'finder-alert-warning' : ''}`} role="alert"><span className="alert-icon">{issues.length ? <ShieldAlert size={18} /> : <AlertCircle size={18} />}</span><div><b>{errorIsRepoSearch ? 'Could not search that repository' : issues.length ? 'Some results may be missing' : 'Could not load issues'}</b><p>{error}</p></div><button onClick={() => errorIsRepoSearch ? searchRepository(undefined, repositoryUrl, true) : setRefreshId((id) => id + 1)} disabled={status === 'loading' || repoLoading}>Try again <ArrowRight size={13} /></button></div>}

      {status === 'ready' && usedCache && <div className="cache-note"><Clock3 size={13} /> Showing saved results from the last 10 minutes.</div>}
      {status === 'loading' && issues.length > 0 && <div className="cache-note"><RefreshCw size={13} className="spin" /> Refreshing issue listings. Your saved results stay available.</div>}

      {(status === 'ready' || status === 'loading') && visibleIssues.length > 0 && <div className="issue-list">{visibleIssues.map((issue) => <IssueCard key={issue.id} issue={issue} referenceTime={lastUpdated} />)}</div>}

      {status === 'ready' && visibleIssues.length === 0 && <div className="finder-empty"><div className="empty-icon"><Search size={23} /></div><h2>{activeRepo ? `No good first issues found in ${activeRepo.fullName}.` : `No issues found${language === 'All languages' ? ' yet' : ` for ${language}`}.`}</h2><p>{activeRepo ? 'This repository has no matching open, unassigned issues right now. Try another repository or check again later.' : language === 'All languages' ? 'There are no matching issues in the selected repositories right now. Try again later, or check another language.' : 'Try another language, or come back later. New issues are added all the time.'}</p>{activeRepo ? <button onClick={clearRepositorySearch}>Browse starter repositories <ArrowRight size={14} /></button> : language !== 'All languages' && <button onClick={() => setLanguage('All languages')}>Show all languages <ArrowRight size={14} /></button>}</div>}

      {status === 'error' && issues.length === 0 && !errorIsRepoSearch && <div className="finder-empty error-empty"><div className="empty-icon"><AlertCircle size={23} /></div><h2>We hit a little detour.</h2><p>GitHub may be temporarily unavailable or the unauthenticated API request limit may have been reached. Try again shortly.</p><button onClick={() => setRefreshId((id) => id + 1)}>Try again <RefreshCw size={13} /></button></div>}

      <div className="finder-footnote"><span className="footnote-spark">✳</span><span>Issues come from public GitHub repositories. We check for open issues with the <b>good first issue</b> label that have no assignee.</span></div>
    </div>

  </main>
}

export default IssueFinder
