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

/* ── Sticky Header, Scroll-Spy & Subtle 3D Scroll-Settle Stage ──────────── */
const header = document.querySelector('.site-header')
const screenFrame = document.querySelector('#screen-link')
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

    // Architectural 3D scroll settle: gently tilts flat as the workbench enters focus
    if (screenFrame && !RM) {
      const rect = screenFrame.getBoundingClientRect()
      const progress = Math.max(0, Math.min(1, (window.innerHeight * 0.88 - rect.top) / (window.innerHeight * 0.56)))
      const eased = 1 - Math.pow(1 - progress, 3)
      screenFrame.style.setProperty('--rx', `${((1 - eased) * 6).toFixed(2)}deg`)
      screenFrame.style.setProperty('--scale', (0.972 + eased * 0.028).toFixed(4))
    }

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

/* Subtle cursor specular highlight on Bento cards (desktop fine pointer only) */
if (FINE && !RM) {
  for (const card of document.querySelectorAll('.bento-card')) {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect()
      card.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(0)}px`)
      card.style.setProperty('--my', `${(e.clientY - r.top).toFixed(0)}px`)
    }, { passive: true })
  }
}

/* Crisp one-shot scroll reveal for cards & size comparison bars */
if (!RM && 'IntersectionObserver' in window) {
  const revealEls = [...document.querySelectorAll('[data-reveal]')]
  const sizeCompare = document.querySelector('#size-compare')
  for (const el of revealEls) el.classList.add('is-armed')
  sizeCompare?.classList.add('is-armed')

  const obs = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      entry.target.classList.add('is-visible')
      if (entry.target.contains(sizeCompare)) sizeCompare?.classList.add('is-visible')
      obs.unobserve(entry.target)
    }
  }, { threshold: 0.14 })

  for (const el of revealEls) obs.observe(el)
}

/* ── Screenshot View Switcher + Inline Zoom Lightbox ────────────────────── */
const shot = document.querySelector('#screen-img')
const caption = document.querySelector('#view-caption')
const views = [...document.querySelectorAll('.switches a')]
const lightbox = document.querySelector('#lightbox')
const lightboxImg = document.querySelector('#lightbox-img')
const lightboxCaption = document.querySelector('#lightbox-caption')
const showcase = document.querySelector('.showcase')
let currentView = views[0] ?? null
let showcaseHovered = false
let autoHoldUntil = 0
let showcaseInView = true

if (showcase) {
  showcase.addEventListener('pointerenter', () => { showcaseHovered = true }, { passive: true })
  showcase.addEventListener('pointerleave', () => { showcaseHovered = false }, { passive: true })
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      showcaseInView = entries[0]?.isIntersecting ?? true
    }, { threshold: 0.2 }).observe(showcase)
  }
}

function showView(view, manual = false) {
  if (!view || !shot || !screenFrame) return
  currentView = view
  if (manual) autoHoldUntil = Date.now() + 15000
  for (const item of views) {
    item.removeAttribute('aria-current')
    item.setAttribute('aria-selected', 'false')
  }
  view.setAttribute('aria-current', 'true')
  view.setAttribute('aria-selected', 'true')
  screenFrame.dataset.view = view.dataset.view || 'workbench'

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
    showView(view, true)
  })
  view.addEventListener('focus', () => { autoHoldUntil = Date.now() + 15000 })
}

if (views.length > 1) {
  window.addEventListener('load', () => {
    for (const view of views) {
      const preload = new Image()
      preload.src = view.href
    }
  }, { once: true })
}

if (!RM && views.length > 1) {
  window.setInterval(() => {
    if (document.hidden || showcaseHovered || !showcaseInView || lightbox?.open || Date.now() < autoHoldUntil) return
    const index = Math.max(0, views.indexOf(currentView))
    showView(views[(index + 1) % views.length])
  }, 5600)
}

document.querySelector('#see-lock')?.addEventListener('click', () => {
  const lockTab = views.find((v) => v.dataset.view === 'context') ?? views[1]
  if (lockTab) showView(lockTab, true)
})

document.querySelector('#see-ai')?.addEventListener('click', () => {
  const aiTab = views.find((v) => v.dataset.view === 'assistant') ?? views[3]
  if (aiTab) showView(aiTab, true)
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
  const CLASSIC_LOOKS = new Set(['glass', 'pearl', 'white'])
  const MATERIAL_CANVAS_SCALE = { flat: 1.525, plush: 1.62, sticker: 1.48, matrix: 1.56 }
  const lookButtons = [...document.querySelectorAll('[data-pick-look]')]
  const materialButtons = [...document.querySelectorAll('[data-pick-material]')]
  const actionButtons = [...document.querySelectorAll('[data-pick-action]')]
  const materialPills = document.querySelector('#gitin-material-pills')
  const materialNote = document.querySelector('#gitin-material-note')
  const canvas = document.querySelector('#gitin-bloub-canvas')
  const fallbackSvg = document.querySelector('.gm-bloub-fallback')
  const statusesRaw = document.querySelector('#gitin-statuses-data')?.textContent
  const statusesMap = statusesRaw ? JSON.parse(statusesRaw) : {}
  const shapesRaw = document.querySelector('#gitin-shapes-data')?.textContent
  const shapes = shapesRaw ? JSON.parse(shapesRaw) : {}
  const engine = window.GitinBloub
  const bloub = engine && typeof engine.mountAvatar === 'function' ? engine : null
  const MASCOT_BASE = 92
  const poses = {
    idle: { state: 'idle' },
    thinking: { state: 'think' },
    sleeping: { state: 'sleep' },
    pending: { state: 'listen', expression: 'curious' },
    cheer: { state: 'idle', expression: 'smile' },
    wink: { state: 'idle' },
    giggle: { state: 'idle' }
  }
  let currentLook = gitinMascot.dataset.look || 'pearl'
  let currentMaterial = gitinMascot.dataset.material || 'flat'
  let currentAction = gitinMascot.dataset.action || 'idle'
  let player = null
  let oneshotTimer = 0
  let popTimer = 0

  function isPale(hex) {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
    if (!m) return false
    const [r, g, b] = m.slice(1).map((h) => parseInt(h, 16))
    return 0.299 * r + 0.587 * g + 0.114 * b > 170
  }

  // Shape swatches use the engine's own silhouettes instead of colored dots.
  for (const swatch of document.querySelectorAll('[data-shape-swatch]')) {
    const data = shapes[swatch.dataset.shapeSwatch]
    if (!data) continue
    swatch.classList.add('is-shape')
    swatch.style.setProperty('--swatch', data.dark)
    const points = data.body
      .map(([x, y]) => `${(50 + (x / 1.35) * 50).toFixed(1)}% ${(50 + (y / 1.35) * 50).toFixed(1)}%`)
      .join(', ')
    swatch.style.clipPath = `polygon(${points})`
  }

  function updateFallback() {
    if (!fallbackSvg) return
    const data = shapes[currentLook]
    if (!data) return
    const points = data.body.map(([x, y]) => `${x},${y}`).join(' ')
    const eyes = data.eyes.map((eye) => eye.map(([x, y]) => `${x},${y}`).join(' '))
    const eyeFill = isPale(data.dark) ? '#000000' : '#ffffff'
    fallbackSvg.querySelectorAll('.gm-fallback-body, .gm-fallback-sheen').forEach((node) => node.setAttribute('points', points))
    fallbackSvg.querySelectorAll('.gm-fallback-eye').forEach((node, i) => {
      node.setAttribute('points', eyes[i] || '')
      node.style.fill = eyeFill
    })
    gitinMascot.style.setProperty('--body-fill', data.dark)
    gitinMascot.style.setProperty('--eye-fill', eyeFill)
  }

  function avatarOptions() {
    const data = shapes[currentLook]
    const pose = poses[currentAction] || poses.idle
    const body = data ? data.dark : '#ffffff'
    const eyes = data && isPale(data.dark) ? '#000000' : '#ffffff'
    return {
      state: pose.state,
      ...(pose.expression ? { expression: pose.expression } : {}),
      shape: currentLook,
      theme: 'dark',
      size: Math.round(MASCOT_BASE * (MATERIAL_CANVAS_SCALE[currentMaterial] || 1.525)),
      color: engine.defineColor({ body, eyes }),
      material: currentMaterial === 'plush' ? { type: 'plush', brush: !RM } : currentMaterial,
      follow: !RM,
      paused: RM,
      onRenderStatus: (status) => {
        if (status === 'ready') gitinMascot.removeAttribute('data-fallback')
        else if (status === 'unavailable' || status === 'error') gitinMascot.setAttribute('data-fallback', '')
      }
    }
  }

  function destroyPlayer() {
    if (player) {
      player.destroy()
      player = null
    }
  }

  function syncPlayer() {
    if (CLASSIC_LOOKS.has(currentLook) || !bloub || !canvas) {
      destroyPlayer()
      return
    }
    // The poster stands in until WebGL reports its first frame (or forever without WebGL 2).
    const options = avatarOptions()
    if (player) {
      player.update(options)
    } else {
      gitinMascot.setAttribute('data-fallback', '')
      player = bloub.mountAvatar(canvas, options)
    }
  }

  function syncMaterialRow() {
    const classic = CLASSIC_LOOKS.has(currentLook)
    if (materialPills) materialPills.hidden = classic
    if (materialNote) materialNote.hidden = !classic
  }

  function applyLook(lookId) {
    const classic = CLASSIC_LOOKS.has(lookId)
    gitinMascot.dataset.look = lookId
    if (classic) {
      gitinMascot.removeAttribute('data-bloub')
      gitinMascot.removeAttribute('data-fallback')
      gitinMascot.style.removeProperty('--body-fill')
      gitinMascot.style.removeProperty('--eye-fill')
    } else {
      gitinMascot.setAttribute('data-bloub', '')
      updateFallback()
      if (!bloub) gitinMascot.setAttribute('data-fallback', '')
    }
    for (const btn of lookButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.pickLook === lookId))
    }
    syncMaterialRow()
    syncPlayer()
  }

  function setLook(lookId) {
    currentLook = lookId
    applyLook(lookId)
    popMascot()
  }

  function setMaterial(materialId) {
    if (CLASSIC_LOOKS.has(currentLook)) return
    currentMaterial = materialId
    gitinMascot.dataset.material = materialId
    gitinStage.dataset.material = materialId
    for (const btn of materialButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.pickMaterial === materialId))
    }
    syncPlayer()
    popMascot()
  }

  function setAction(actionId) {
    window.clearTimeout(oneshotTimer)
    currentAction = actionId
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
    if (!CLASSIC_LOOKS.has(currentLook) && player) {
      if (actionId === 'wink') player.play('wink')
      else if (actionId === 'giggle') player.play('laugh')
      else if (actionId === 'cheer') player.play('nod')
      syncPlayer()
    }
    if (actionId === 'cheer' || actionId === 'wink' || actionId === 'giggle') {
      const ms = actionId === 'cheer' ? 1550 : 1150
      oneshotTimer = window.setTimeout(() => setAction('idle'), ms)
    }
  }

  function popMascot() {
    window.clearTimeout(popTimer)
    gitinMascot.classList.remove('is-pop')
    void gitinMascot.offsetWidth
    gitinMascot.classList.add('is-pop')
    popTimer = window.setTimeout(() => gitinMascot.classList.remove('is-pop'), 360)
  }

  for (const btn of lookButtons) {
    btn.addEventListener('click', () => setLook(btn.dataset.pickLook))
  }
  for (const btn of materialButtons) {
    btn.addEventListener('click', () => setMaterial(btn.dataset.pickMaterial))
  }
  for (const btn of actionButtons) {
    btn.addEventListener('click', () => setAction(btn.dataset.pickAction))
  }
  gitinMascot.addEventListener('click', () => setAction('giggle'))

  applyLook(currentLook)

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
const recCard = downloads.find((el) => el.dataset.os === detectedOs)
if (recCard) {
  recCard.classList.add('is-recommended')
  const badge = recCard.querySelector('.dl-badge')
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
            const em = version.querySelector('.rel-size')
            if (b) b.textContent = release.tag_name
            if (em) em.textContent = size
          }
          const bentoSize = document.querySelector('#bento-size')
          if (bentoSize) bentoSize.textContent = size
          if (isWindows && cta) cta.href = link.href
          if (isWindows && navCta) navCta.href = link.href
        }
      }
    })
    .catch(() => { /* Keep fallback Releases links */ })
}
