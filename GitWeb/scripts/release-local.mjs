// Publica uma release do Windows a partir da máquina local.
//
// Caminho alternativo para quando o CI não puder empacotar (Actions fora do
// ar, cota esgotada). Reproduz o que o gitweb-auto-release faz: calcula a
// próxima versão a partir da última tag, empacota e sobe os arquivos para uma
// Release nova — só do Windows.
//
// Uso:
//   npm run release:local            -> bump de patch a partir da última tag
//   npm run release:local -- 0.2.0   -> versão explícita
//   npm run release:local -- --dry-run
//
// Auto-update is enabled: the build is signed with the updater key and the
// Release gets a latest.json manifest (Windows only, like this script).
// Set TAURI_SIGNING_PRIVATE_KEY (literal key or path) and, when the key has a
// password, TAURI_SIGNING_PRIVATE_KEY_PASSWORD.

import { execFileSync, execSync } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkgPath = join(projectDir, 'package.json')
const lockPath = join(projectDir, 'package-lock.json')

// O instalador e o título da Release usam o productName do Tauri.
const tauriConfig = JSON.parse(readFileSync(join(projectDir, 'src-tauri', 'tauri.conf.json'), 'utf8'))
const productName = tauriConfig.productName
if (!productName) {
  console.error('\n✖ productName não encontrado no src-tauri/tauri.conf.json\n')
  process.exit(1)
}

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const explicitVersion = args.find((a) => /^\d+\.\d+\.\d+$/.test(a))

const run = (cmd, opts = {}) =>
  execSync(cmd, { cwd: projectDir, stdio: 'inherit', ...opts })

// Sem shell: no Windows o execSync cai no cmd.exe, onde aspas simples são
// literais e um padrão como 'v*.*.*' chegaria ao git com as aspas junto.
const git = (...args) =>
  execFileSync('git', args, { cwd: projectDir, encoding: 'utf8' }).trim()

function fail(msg) {
  console.error(`\n✖ ${msg}\n`)
  process.exit(1)
}

// --- Pré-condições -------------------------------------------------------

try {
  execFileSync('gh', ['auth', 'status'], { stdio: 'ignore' })
} catch {
  fail('GitHub CLI não autenticado. Rode: gh auth login')
}

// A Release aponta para o commit atual, então um working tree sujo publicaria
// um binário que não corresponde a nenhum commit do repositório.
if (git('status', '--porcelain')) {
  fail('Working tree sujo. Faça commit ou stash antes de publicar.')
}

const sha = git('rev-parse', 'HEAD')
if (git('rev-parse', 'origin/main') !== sha) {
  fail('HEAD não é igual a origin/main. Faça push (ou pull) antes de publicar.')
}

// The updater artifacts and latest.json must be signed, or clients would
// reject the update (and an unsigned manifest could not be trusted anyway).
const signingKeyPath = process.env.TAURI_SIGNING_PRIVATE_KEY_PATH
const signingKey =
  process.env.TAURI_SIGNING_PRIVATE_KEY ||
  (signingKeyPath && existsSync(signingKeyPath) ? readFileSync(signingKeyPath, 'utf8').trim() : '')
if (!signingKey) {
  fail('Defina TAURI_SIGNING_PRIVATE_KEY (ou TAURI_SIGNING_PRIVATE_KEY_PATH) para assinar a atualização.')
}

// --- Versão --------------------------------------------------------------

execSync('git fetch --tags origin', { cwd: projectDir, stdio: 'ignore' })
const latestTag = git('tag', '-l', 'v*.*.*', '--sort=-v:refname').split('\n')[0] || ''

let version = explicitVersion
if (!version) {
  if (!latestTag) fail('Nenhuma tag v*.*.* encontrada; passe a versão explicitamente.')
  const [major, minor, patch] = latestTag.replace(/^v/, '').split('.').map(Number)
  version = `${major}.${minor}.${patch + 1}`
}
const tag = `v${version}`

if (git('tag', '-l', tag)) fail(`A tag ${tag} já existe.`)

console.log(`\n  última tag : ${latestTag || '(nenhuma)'}`)
console.log(`  publicando : ${tag}`)
console.log(`  commit     : ${sha.slice(0, 7)}\n`)

if (dryRun) {
  console.log('--dry-run: nada foi construído nem publicado.')
  process.exit(0)
}

// --- Build ---------------------------------------------------------------

// O CI bumpa a versão sem commitar (só a tag é enviada); o mesmo vale aqui, e
// por isso package.json e package-lock.json são restaurados no finally.
const originalPkg = readFileSync(pkgPath, 'utf8')
const originalLock = readFileSync(lockPath, 'utf8')

try {
  const pkg = JSON.parse(originalPkg)
  pkg.version = version
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')

  console.log('→ lint')
  run('npm run lint')

  console.log('→ typecheck')
  run('npm run typecheck')

  console.log('→ testes')
  run('npm test')

  console.log('→ build e empacotamento do Windows')
  run('npx tauri build --bundles nsis', { env: { ...process.env, TAURI_SIGNING_PRIVATE_KEY: signingKey } })

  // O nome que o bundler NSIS do Tauri dá ao instalador.
  const bundleDir = join('src-tauri', 'target', 'release', 'bundle', 'nsis')
  const exeName = `${productName}_${version}_x64-setup.exe`
  const exe = join(bundleDir, exeName)
  const sig = `${exe}.sig`
  for (const f of [exe, sig]) {
    // throw, not fail(): fail() exits on the spot and would skip the finally
    // that puts package.json and package-lock.json back.
    if (!existsSync(join(projectDir, f))) throw new Error(`Esperado mas não gerado: ${f}`)
  }

  // --- Notas ---------------------------------------------------------------

  const logArgs = latestTag
    ? ['log', '--format=%s', '--no-merges', `${latestTag}..HEAD`]
    : ['log', '--format=%s', '--no-merges', '-1', 'HEAD']
  const commits = git(...logArgs)
    .split('\n')
    .filter((s) => s && !s.startsWith('chore(gitweb): release '))
    .map((s) => `- ${s}`)
    .join('\n')

  const compare = latestTag
    ? `**Changelog completo:** [${latestTag}...${tag}](https://github.com/nobugd/Gitloom/compare/${latestTag}...${tag})`
    : ''

  const notes = `## O que mudou

${commits || '- Sem commits de produto desde a tag anterior.'}

---

> **Somente Windows nesta versão.** Gerada localmente, fora do CI. Os builds
> de Linux voltam na próxima release publicada pelo CI. O macOS não é mais empacotado.

${compare}
`
  const notesPath = join(projectDir, bundleDir, 'release-notes.md')
  writeFileSync(notesPath, notes)

  // O mesmo gerador do CI. Este caminho publica só Windows; o manifesto
  // aponta para o asset fixado nesta tag.
  const manifestPath = join(projectDir, bundleDir, 'latest.json')
  execFileSync(process.execPath, [
    join(projectDir, 'scripts', 'updater-manifest.mjs'),
    manifestPath,
    tag,
    notesPath,
    sig
  ], { cwd: projectDir, stdio: 'inherit' })

  const files = [exe, sig, manifestPath]

  console.log(`→ publicando ${tag}`)
  execFileSync(
    'gh',
    [
      'release', 'create', tag,
      '--repo', 'nobugd/Gitloom',
      '--target', sha,
      '--title', `${productName} ${tag}`,
      '--notes-file', notesPath,
      '--latest',
      ...files
    ],
    { cwd: projectDir, stdio: 'inherit' }
  )

  console.log(`\n✔ ${tag} publicada.`)
} catch (err) {
  console.error(`\n✖ ${err instanceof Error ? err.message : String(err)}\n`)
  process.exitCode = 1
} finally {
  writeFileSync(pkgPath, originalPkg)
  writeFileSync(lockPath, originalLock)
}
