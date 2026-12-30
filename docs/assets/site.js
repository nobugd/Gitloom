const language = document.querySelector('#language')
document.addEventListener('click', (event) => {
  if (!language.contains(event.target)) language.open = false
})
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && language.open) {
    language.open = false
    language.querySelector('summary').focus()
  }
})

// 用同一张原图同时提供工作台预览和放大入口，未启用脚本时也能逐张查看。
const screenLink = document.querySelector('.screen')
const shot = screenLink.querySelector('img')
const views = document.querySelectorAll('.switches a')
function showView(view) {
  for (const item of views) item.removeAttribute('aria-current')
  view.setAttribute('aria-current', 'true')
  shot.src = screenLink.href = view.href
  shot.alt = document.querySelector('figcaption span').textContent = view.dataset.alt
}
for (const view of views) {
  view.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    showView(view)
  })
}
document.querySelector('#see-lock').addEventListener('click', () => showView(views[1]))

// 演示只操作本页的三行示例文件。先暂存、后锁定时保留暂存状态并阻止误提交。
const demo = document.querySelector('.demo')
const files = [...demo.querySelectorAll('.file input')]
const summary = demo.querySelector('.commit input')
const submit = demo.querySelector('[type=submit]')
const stage = document.querySelector('#stage')
const statusLine = demo.querySelector('output')
const locked = (file) => file.closest('.file').querySelector('button').getAttribute('aria-pressed') === 'true'
function syncDemo() {
  const blocked = files.some((file) => file.checked && locked(file))
  for (const file of files) {
    // 已暂存的锁定项可取消勾选，未暂存的锁定项不可再次勾选。
    file.disabled = locked(file) && !file.checked
  }
  statusLine.textContent = blocked ? statusLine.dataset.blocked : statusLine.dataset.default
  submit.disabled = blocked || !summary.value.trim() || !files.some((file) => file.checked)
  stage.disabled = files.every((file) => locked(file) || file.checked)
}
for (const file of files) {
  const button = file.closest('.file').querySelector('button')
  button.addEventListener('click', () => {
    button.setAttribute('aria-pressed', String(!locked(file)))
    syncDemo()
  })
}
stage.addEventListener('click', () => {
  for (const file of files) if (!locked(file)) file.checked = true
  syncDemo()
})
demo.addEventListener('input', syncDemo)
demo.addEventListener('keydown', (event) => {
  if (event.ctrlKey && event.key === 'Enter') {
    event.preventDefault()
    if (!submit.disabled) demo.requestSubmit()
  }
})
demo.addEventListener('submit', (event) => {
  event.preventDefault()
  if (submit.disabled) return
  const count = files.filter((file) => file.checked).length
  statusLine.textContent = demo.dataset.done.replace('{count}', count).replace('{left}', files.length - count)
  demo.classList.add('done')
  for (const control of demo.querySelectorAll('input,button:not([type=reset])')) control.disabled = true
})
demo.addEventListener('reset', () => {
  demo.classList.remove('done')
  for (const control of demo.querySelectorAll('input,button')) control.disabled = false
  for (const file of files) file.checked = file.defaultChecked
  summary.value = summary.defaultValue
  for (const button of demo.querySelectorAll('.file button')) button.setAttribute('aria-pressed', button.dataset.initial)
  syncDemo()
})
for (const button of demo.querySelectorAll('.file button')) button.dataset.initial = button.getAttribute('aria-pressed')
syncDemo()

// 下载地址随版本变化。只使用本仓库的发布附件，缺少附件或请求失败时保留 Releases 链接。
const cta = document.querySelector('#cta')
const windows = /Windows/.test(navigator.userAgent)
const downloads = document.querySelectorAll('[data-asset]')
const latest = downloads[0].href
if (windows || (/Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent))) {
  cta.querySelector('span').textContent = windows ? cta.dataset.windows : cta.dataset.linux
}
fetch(latest.replace('github.com/', 'api.github.com/repos/'))
  .then((response) => response.ok ? response.json() : null)
  .then((release) => {
    if (!release?.assets) return
    for (const link of downloads) {
      const asset = release.assets.find((file) => file.name.endsWith(link.dataset.asset))
      if (!asset?.browser_download_url.startsWith(latest.replace('/latest', '/download/'))) continue
      const size = (asset.size / 1000000).toFixed(1) + ' MB'
      link.href = asset.browser_download_url
      link.querySelector('code').textContent = size
      if (link === downloads[0]) {
        const version = document.querySelector('#version')
        version.href = latest
        version.querySelector('b').textContent = release.tag_name
        version.querySelector('span').textContent = size
        if (windows) cta.href = link.href
      }
    }
  })
  .catch(() => { /* 离线或请求限流时仍可通过原链接访问发布页。 */ })
