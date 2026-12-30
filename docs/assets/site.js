const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const FINE = window.matchMedia('(hover: hover) and (pointer: fine)').matches

/* ── Language Menu ──────────────────────────────────────────────────────── */
const language = document.querySelector('#language')
if (language) {
  document.addEventListener('click', (event) => {
    if (!language.contains(event.target)) language.open = false
  })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && language.open) {
      language.open = false
      language.querySelector('summary')?.focus()
    }
  })
}

/* ── Sticky Header & Scroll-Spy ─────────────────────────────────────────── */
const header = document.querySelector('.site-header')
const navLinks = [...document.querySelectorAll('.site-header nav a[data-nav]')]
const sections = navLinks.map((a) => document.getElementById(a.dataset.nav)).filter(Boolean)

let scrollQueued = false
function onScroll() {
  if (scrollQueued) return
  scrollQueued = true
  requestAnimationFrame(() => {
    scrollQueued = false
    const y = window.scrollY
    header?.classList.toggle('is-scrolled', y > 36)

    let activeId = sections[0]?.id ?? ''
    const probe = y + 160
    for (const sec of sections) {
      if (sec.offsetTop <= probe) activeId = sec.id
    }
    for (const link of navLinks) {
      link.classList.toggle('is-active', link.dataset.nav === activeId)
    }
  })
}
window.addEventListener('scroll', onScroll, { passive: true })
onScroll()

/* ── Screenshot View Switcher + Inline Zoom Lightbox ────────────────────── */
const screenFrame = document.querySelector('#screen-link')
const shot = document.querySelector('#screen-img')
const caption = document.querySelector('#view-caption')
const views = [...document.querySelectorAll('.switches a')]
const lightbox = document.querySelector('#lightbox')
const lightboxImg = document.querySelector('#lightbox-img')
const lightboxCaption = document.querySelector('#lightbox-caption')

function showView(view) {
  if (!view || !shot || !screenFrame) return
  for (const item of views) {
    item.removeAttribute('aria-current')
    item.setAttribute('aria-selected', 'false')
  }
  view.setAttribute('aria-current', 'true')
  view.setAttribute('aria-selected', 'true')

  const nextSrc = view.href
  const nextAlt = view.dataset.alt ?? ''
  if (shot.src !== nextSrc) {
    shot.classList.add('is-swapping')
    const finish = () => shot.classList.remove('is-swapping')
    shot.addEventListener('load', finish, { once: true })
    shot.src = nextSrc
    window.setTimeout(finish, 220)
  }
  screenFrame.href = nextSrc
  shot.alt = nextAlt
  if (caption) caption.textContent = nextAlt
}

for (const view of views) {
  view.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    showView(view)
  })
}

document.querySelector('#see-lock')?.addEventListener('click', () => {
  const lockTab = views.find((v) => v.dataset.view === 'context') ?? views[1]
  if (lockTab) showView(lockTab)
})

document.querySelector('#see-ai')?.addEventListener('click', () => {
  const aiTab = views.find((v) => v.dataset.view === 'assistant') ?? views[3]
  if (aiTab) showView(aiTab)
})

if (screenFrame && lightbox instanceof HTMLDialogElement && lightboxImg) {
  screenFrame.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    lightboxImg.src = shot.src
    lightboxImg.alt = shot.alt
    if (lightboxCaption) lightboxCaption.textContent = shot.alt
    lightbox.showModal()
  })
  document.querySelector('#lightbox-close')?.addEventListener('click', () => lightbox.close())
  lightbox.addEventListener('click', (event) => {
    if (event.target === lightbox) lightbox.close()
  })
}

/* ── Interactive Gitin AI Companion Studio ──────────────────────────────── */
const gitinMascot = document.querySelector('#gitin-mascot')
const gitinStage = document.querySelector('#gitin-stage')
const gitinStatus = document.querySelector('#gitin-status')
if (gitinMascot && gitinStage) {
  const lookButtons = [...document.querySelectorAll('[data-pick-look]')]
  const actionButtons = [...document.querySelectorAll('[data-pick-action]')]
  const statusesRaw = document.querySelector('#gitin-statuses-data')?.textContent
  const statusesMap = statusesRaw ? JSON.parse(statusesRaw) : {}
  let oneshotTimer = 0

  function setLook(lookId) {
    gitinMascot.dataset.look = lookId
    for (const btn of lookButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.pickLook === lookId))
    }
  }

  function setAction(actionId) {
    window.clearTimeout(oneshotTimer)
    gitinMascot.dataset.action = ''
    void gitinMascot.offsetWidth
    gitinMascot.dataset.action = actionId
    gitinStage.dataset.action = actionId
    for (const btn of actionButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.pickAction === actionId))
    }
    if (gitinStatus && statusesMap[actionId]) {
      gitinStatus.textContent = statusesMap[actionId]
    }
    if (actionId === 'cheer' || actionId === 'wink' || actionId === 'giggle') {
      const ms = actionId === 'cheer' ? 1500 : 1100
      oneshotTimer = window.setTimeout(() => setAction('idle'), ms)
    }
  }

  for (const btn of lookButtons) {
    btn.addEventListener('click', () => setLook(btn.dataset.pickLook))
  }
  for (const btn of actionButtons) {
    btn.addEventListener('click', () => setAction(btn.dataset.pickAction))
  }
  gitinMascot.addEventListener('click', () => setAction('giggle'))

  if (FINE && !RM) {
    const studio = document.querySelector('#gitin-studio')
    studio?.addEventListener('pointermove', (e) => {
      const r = gitinMascot.getBoundingClientRect()
      const cx = r.left + r.width / 2
      const cy = r.top + r.height / 2
      const lx = Math.max(-1, Math.min(1, (e.clientX - cx) / 140)) * 5
      const ly = Math.max(-1, Math.min(1, (e.clientY - cy) / 140)) * 4
      gitinMascot.style.setProperty('--lx', lx.toFixed(2))
      gitinMascot.style.setProperty('--ly', ly.toFixed(2))
    }, { passive: true })
    studio?.addEventListener('pointerleave', () => {
      gitinMascot.style.setProperty('--lx', '0')
      gitinMascot.style.setProperty('--ly', '0')
    })
  }
}

/* ── Interactive Commit & File-Lock Simulator ───────────────────────────── */
const demo = document.querySelector('.demo')
if (demo) {
  const files = [...demo.querySelectorAll('.file input')]
  const rows = [...demo.querySelectorAll('.file')]
  const summary = demo.querySelector('.commit input')
  const submit = demo.querySelector('[type=submit]')
  const stage = document.querySelector('#stage')
  const statusLine = demo.querySelector('output')
  const stagedCountEl = document.querySelector('#demo-staged-count')
  const lockedCountEl = document.querySelector('#demo-locked-count')
  const diffNameEl = document.querySelector('#demo-diff-name')
  const diffLinesEl = document.querySelector('#demo-diff-lines')
  const diffsRaw = document.querySelector('#demo-diffs-data')?.textContent
  const diffsMap = diffsRaw ? JSON.parse(diffsRaw) : {}

  const isLocked = (file) => file.closest('.file').querySelector('.lock-btn').getAttribute('aria-pressed') === 'true'

  function renderDiff(fileName) {
    for (const row of rows) row.classList.toggle('is-selected', row.dataset.file === fileName)
    if (diffNameEl) diffNameEl.textContent = fileName
    if (!diffLinesEl) return
    const lines = diffsMap[fileName] ?? []
    diffLinesEl.innerHTML = ''
    for (const line of lines) {
      const code = document.createElement('code')
      code.className = line.startsWith('+') ? 'is-add' : 'is-del'
      code.textContent = line
      diffLinesEl.appendChild(code)
    }
  }

  function syncDemo() {
    const blocked = files.some((file) => file.checked && isLocked(file))
    let stagedCount = 0
    let lockedCount = 0
    for (const file of files) {
      const lock = isLocked(file)
      if (lock) lockedCount++
      if (file.checked) stagedCount++
      file.disabled = lock && !file.checked
    }
    if (stagedCountEl) stagedCountEl.textContent = String(stagedCount)
    if (lockedCountEl) lockedCountEl.textContent = String(lockedCount)
    demo.classList.toggle('is-blocked', blocked)
    if (!demo.classList.contains('done')) {
      statusLine.textContent = blocked ? statusLine.dataset.blocked : statusLine.dataset.default
    }
    submit.disabled = blocked || !summary.value.trim() || stagedCount === 0
    stage.disabled = files.every((file) => isLocked(file) || file.checked)
  }

  for (const row of rows) {
    const fileName = row.dataset.file
    const selectBtn = row.querySelector('.file-select')
    const lockBtn = row.querySelector('.lock-btn')
    lockBtn.dataset.initial = lockBtn.getAttribute('aria-pressed')

    selectBtn.addEventListener('click', () => renderDiff(fileName))
    lockBtn.addEventListener('click', () => {
      const next = lockBtn.getAttribute('aria-pressed') !== 'true'
      lockBtn.setAttribute('aria-pressed', String(next))
      renderDiff(fileName)
      syncDemo()
    })
  }

  stage.addEventListener('click', () => {
    for (const file of files) if (!isLocked(file)) file.checked = true
    syncDemo()
  })

  demo.addEventListener('input', syncDemo)
  demo.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      if (!submit.disabled) demo.requestSubmit()
    }
  })

  demo.addEventListener('submit', (event) => {
    event.preventDefault()
    if (submit.disabled) return
    const count = files.filter((file) => file.checked).length
    const hash = Math.random().toString(16).slice(2, 9)
    statusLine.textContent = demo.dataset.done
      .replace('{hash}', hash)
      .replace('{count}', String(count))
      .replace('{left}', String(files.length - count))
    demo.classList.remove('is-blocked')
    demo.classList.add('done')
    for (const control of demo.querySelectorAll('input, button:not([type=reset]):not(.file-select)')) {
      control.disabled = true
    }
  })

  demo.addEventListener('reset', () => {
    demo.classList.remove('done', 'is-blocked')
    for (const control of demo.querySelectorAll('input, button')) control.disabled = false
    for (const file of files) file.checked = file.defaultChecked
    summary.value = summary.defaultValue
    for (const btn of demo.querySelectorAll('.lock-btn')) btn.setAttribute('aria-pressed', btn.dataset.initial)
    renderDiff(rows[0]?.dataset.file ?? '')
    syncDemo()
  })

  syncDemo()
}

/* ── Smart OS Detection & Live GitHub Releases Hydrator ─────────────────── */
const cta = document.querySelector('#cta')
const navCta = document.querySelector('#nav-cta')
const isWindows = /Windows/.test(navigator.userAgent)
const isLinux = /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent)
const downloads = [...document.querySelectorAll('[data-asset]')]

if (cta && (isWindows || isLinux)) {
  cta.querySelector('span').textContent = isWindows ? cta.dataset.windows : cta.dataset.linux
}

const detectedOs = isWindows ? 'windows' : isLinux ? 'linux' : 'windows'
const recRow = downloads.find((el) => el.dataset.os === detectedOs)
if (recRow) {
  const badge = recRow.querySelector('.dl-badge')
  if (badge) badge.hidden = false
}

const latest = downloads[0]?.href
if (latest) {
  fetch(latest.replace('github.com/', 'api.github.com/repos/'))
    .then((response) => (response.ok ? response.json() : null))
    .then((release) => {
      if (!release?.assets) return
      for (const link of downloads) {
        const asset = release.assets.find((file) => file.name.endsWith(link.dataset.asset))
        if (!asset?.browser_download_url.startsWith(latest.replace('/latest', '/download/'))) continue
        const size = `${(asset.size / 1000000).toFixed(1)} MB`
        link.href = asset.browser_download_url
        const sizeEl = link.querySelector('.dl-size')
        if (sizeEl) sizeEl.textContent = size
        if (link === downloads[0]) {
          const version = document.querySelector('#version')
          if (version) {
            version.href = latest
            const b = version.querySelector('b')
            const s = version.querySelector('.rel-size')
            if (b) b.textContent = release.tag_name
            if (s) s.textContent = size
          }
          if (isWindows && cta) cta.href = link.href
          if (isWindows && navCta) navCta.href = link.href
        }
      }
    })
    .catch(() => { /* Keep fallback Releases links */ })
}
