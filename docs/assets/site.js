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

/* ── Beat 1: Woven Loom Filament Canvas (Brand Signature) ───────────────── */
const loomCanvas = document.querySelector('#loom-canvas')
if (loomCanvas instanceof HTMLCanvasElement) {
  const ctx = loomCanvas.getContext('2d')
  if (ctx) {
    const ribbons = [
      { y: 0.34, amp: 56, freq: 1.55, phase: 0.0, speed: 0.00034, strands: 11, spread: 34, color: [16, 58, 250], alpha: 0.24 },
      { y: 0.44, amp: 68, freq: 1.25, phase: 1.7, speed: 0.00028, strands: 12, spread: 38, color: [3, 122, 255], alpha: 0.28 },
      { y: 0.54, amp: 52, freq: 1.75, phase: 3.1, speed: 0.00040, strands: 9, spread: 26, color: [0, 201, 255], alpha: 0.24 },
      { y: 0.62, amp: 38, freq: 2.05, phase: 4.5, speed: 0.00031, strands: 6, spread: 18, color: [128, 252, 227], alpha: 0.22 }
    ]

    let width = 0
    let height = 0
    let mx = 0
    let my = 0
    let tx = 0
    let ty = 0
    let visible = true
    let rafId = 0

    const resize = () => {
      const rect = loomCanvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      loomCanvas.width = Math.round(width * dpr)
      loomCanvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (RM) draw(1800)
    }

    const draw = (time) => {
      ctx.clearRect(0, 0, width, height)
      mx += (tx - mx) * 0.05
      my += (ty - my) * 0.05

      const steps = width < 640 ? 28 : 48
      for (const r of ribbons) {
        const [cr, cg, cb] = r.color
        for (let s = 0; s < r.strands; s++) {
          const ratio = r.strands > 1 ? s / (r.strands - 1) - 0.5 : 0
          const centerBoost = 1 - Math.abs(ratio) * 1.45
          const alpha = r.alpha * Math.max(0.2, centerBoost)
          ctx.beginPath()
          for (let i = 0; i <= steps; i++) {
            const u = i / steps
            const x = u * width
            const envelope = Math.sin(u * Math.PI)
            const wave =
              Math.sin(u * Math.PI * r.freq + r.phase + time * r.speed + ratio * 0.45) * r.amp * envelope +
              Math.cos(u * Math.PI * (r.freq * 0.65) - time * r.speed * 0.7) * (r.amp * 0.34)
            const twist = Math.sin(u * Math.PI * 2 + r.phase + time * r.speed * 0.8) * r.spread * ratio
            const parallax = (my * 22 + mx * 14 * (u - 0.5)) * (0.5 + Math.abs(ratio))
            const y = height * r.y + wave + twist + parallax
            if (i === 0) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          }
          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha.toFixed(3)})`
          ctx.lineWidth = Math.abs(ratio) < 0.14 ? 1.35 : 0.85
          ctx.stroke()
        }
      }
    }

    const tick = (now) => {
      if (!visible) {
        rafId = 0
        return
      }
      draw(now)
      rafId = requestAnimationFrame(tick)
    }

    resize()
    window.addEventListener('resize', resize, { passive: true })

    if (FINE && !RM) {
      window.addEventListener('pointermove', (e) => {
        tx = (e.clientX / window.innerWidth - 0.5) * 2
        ty = (e.clientY / window.innerHeight - 0.5) * 2
      }, { passive: true })
    }

    if (!RM) {
      if ('IntersectionObserver' in window) {
        new IntersectionObserver((entries) => {
          visible = entries[0]?.isIntersecting ?? true
          if (visible && !rafId) rafId = requestAnimationFrame(tick)
        }, { threshold: 0.01 }).observe(loomCanvas)
      }
      rafId = requestAnimationFrame(tick)
    }
  }
}

/* ── Beat 2: Sticky Header, Scroll-Spy & 3D Workbench Stage ─────────────── */
const header = document.querySelector('.site-header')
const screenFrame = document.querySelector('#screen-link')
const navLinks = [...document.querySelectorAll('.site-header nav a[data-nav]')]
const sections = navLinks.map((a) => document.getElementById(a.dataset.nav)).filter(Boolean)

let pointerRx = 0
let pointerRy = 0
let scrollRx = 0
let scrollScale = 1

function paintStage() {
  if (!screenFrame || RM) return
  screenFrame.style.setProperty('--rx', `${(scrollRx + pointerRx).toFixed(2)}deg`)
  screenFrame.style.setProperty('--ry', `${pointerRy.toFixed(2)}deg`)
  screenFrame.style.setProperty('--scale', scrollScale.toFixed(4))
}

let scrollQueued = false
function onScroll() {
  if (scrollQueued) return
  scrollQueued = true
  requestAnimationFrame(() => {
    scrollQueued = false
    const y = window.scrollY
    header?.classList.toggle('is-scrolled', y > 36)

    // Scroll-linked 3D perspective settle for Hero Workbench showcase
    if (screenFrame && !RM) {
      const rect = screenFrame.getBoundingClientRect()
      const progress = Math.max(0, Math.min(1, (window.innerHeight * 0.86 - rect.top) / (window.innerHeight * 0.55)))
      const eased = 1 - Math.pow(1 - progress, 3)
      scrollRx = (1 - eased) * 6.5
      scrollScale = 0.968 + eased * 0.032
      paintStage()
    }

    // Active section scroll-spy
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

const stage3d = screenFrame?.parentElement
if (screenFrame && stage3d && FINE && !RM) {
  // Measure the untransformed stage, not the tilted frame: using the frame's
  // own transformed rect creates a feedback loop that makes the card jitter.
  let tiltQueued = 0
  const paintTilt = () => {
    tiltQueued = 0
    paintStage()
  }
  stage3d.addEventListener('pointermove', (e) => {
    const r = stage3d.getBoundingClientRect()
    if (!r.width || !r.height) return
    const nx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
    const ny = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))
    pointerRy = (nx - 0.5) * 4.2
    pointerRx = (0.5 - ny) * 3.0
    screenFrame.style.setProperty('--glare-x', `${(nx * 100).toFixed(1)}%`)
    screenFrame.style.setProperty('--glare-y', `${(ny * 100).toFixed(1)}%`)
    if (!tiltQueued) tiltQueued = requestAnimationFrame(paintTilt)
  }, { passive: true })
  stage3d.addEventListener('pointerleave', () => {
    pointerRx = 0
    pointerRy = 0
    paintStage()
  })
}

/* Bento cursor-tracking spotlight borders & size-bar draw-in */
if (FINE && !RM) {
  for (const card of document.querySelectorAll('.bento-card')) {
    let rect = card.getBoundingClientRect()
    card.addEventListener('pointerenter', () => {
      rect = card.getBoundingClientRect()
    }, { passive: true })
    card.addEventListener('pointermove', (e) => {
      card.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(0)}px`)
      card.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(0)}px`)
    }, { passive: true })
  }
}

const sizeCompare = document.querySelector('.size-compare')
if (sizeCompare && !RM && 'IntersectionObserver' in window) {
  sizeCompare.classList.add('is-armed')
  const obs = new IntersectionObserver((entries) => {
    if (entries[0]?.isIntersecting) {
      sizeCompare.classList.add('is-visible')
      obs.disconnect()
    }
  }, { threshold: 0.3 })
  obs.observe(sizeCompare)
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
  showcase.addEventListener('pointerenter', () => {
    showcaseHovered = true
  }, { passive: true })
  showcase.addEventListener('pointerleave', () => {
    showcaseHovered = false
  }, { passive: true })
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
    window.setTimeout(finish, 260)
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
  view.addEventListener('focus', () => {
    autoHoldUntil = Date.now() + 15000
  })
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
  }, 5200)
}

document.querySelector('#see-lock')?.addEventListener('click', () => {
  const lockTab = views.find((v) => v.dataset.view === 'context') ?? views[1]
  if (lockTab) showView(lockTab, true)
})

document.querySelector('#see-ai')?.addEventListener('click', () => {
  const aiTab = views.find((v) => v.dataset.view === 'assistant') ?? views[3]
  if (aiTab) showView(aiTab, true)
})

/* ── Interactive Gitin AI Companion Studio ──────────────────────────────── */
const gitinMascot = document.querySelector('#gitin-mascot')
const gitinStage = document.querySelector('#gitin-stage')
const gitinStatus = document.querySelector('#gitin-status')
if (gitinMascot && gitinStage) {
  const lookButtons = [...document.querySelectorAll('[data-pick-look]')]
  const materialButtons = [...document.querySelectorAll('[data-pick-material]')]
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

  function setMaterial(materialId) {
    gitinMascot.dataset.material = materialId
    for (const btn of materialButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.pickMaterial === materialId))
    }
  }

  function setAction(actionId) {
    window.clearTimeout(oneshotTimer)
    // Restart one-shot animations cleanly when re-clicked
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
      const ms = actionId === 'cheer' ? 1600 : 1200
      oneshotTimer = window.setTimeout(() => setAction('idle'), ms)
    }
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

/* ── Beat 3: Interactive Commit & File-Lock Simulator ───────────────────── */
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
      // 已暂存的锁定项允许取消勾选；未暂存的锁定项禁止再勾选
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
    .catch(() => { /* Keep default Releases links cleanly when offline or rate-limited */ })
}
