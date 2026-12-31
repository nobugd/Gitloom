// Monta o latest.json, o feed do atualizador do Tauri, a partir das
// assinaturas (.sig) que o build deixa ao lado de cada pacote de atualização.
// Uma vez só, depois de todos os builds: cada job de plataforma mesclando o
// seu no mesmo arquivo da release podia apagar o de outro que terminasse junto.
//
// Uso: node scripts/updater-manifest.mjs <saída.json> <tag> <notas.md> <arquivo.sig>...

import { readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { pathToFileURL } from 'node:url'

const REPO = 'nobugd/Gitloom'

// Pacote de atualização -> chaves do latest.json: `{os}-{arch}`, que versões
// antigas do plugin leem, e `{os}-{arch}-{pacote}`, que as novas preferem.
const PLATFORMS = [
  [/-setup\.exe$/, ['windows-x86_64', 'windows-x86_64-nsis']],
  [/\.AppImage$/, ['linux-x86_64', 'linux-x86_64-appimage']],
  [/\.deb$/, ['linux-x86_64-deb']]
]

// O updater exige que a versão anunciada no manifesto seja a mesma assinada
// dentro do trusted comment (`requireSignedVersion`). Sem essa checagem um
// manifesto com a versão errada (ou assinaturas antigas) iria para a release e
// todos os clientes rejeitariam a atualização.
function checkSignedVersion(sigPath, version) {
  const decoded = Buffer.from(readFileSync(sigPath, 'utf8').trim(), 'base64').toString('utf8')
  const trusted = decoded.split('\n').find((line) => line.startsWith('trusted comment:')) || ''
  const field = trusted.split('\t').find((part) => part.startsWith('version:'))
  const signed = field ? field.slice('version:'.length).trim() : ''
  if (signed.replace(/^v/, '') !== version) {
    throw new Error(`${basename(sigPath)} assinado para a versão "${signed || '(ausente)'}", esperada "${version}"`)
  }
}

/** `signatures`: caminhos dos .sig, cada um com o nome do pacote + ".sig", como na release. */
export function updaterManifest({ version, tag, notes, signatures }) {
  const platforms = {}
  for (const sigPath of signatures) {
    const asset = basename(sigPath).replace(/\.sig$/, '')
    const keys = PLATFORMS.find(([pattern]) => pattern.test(asset))?.[1]
    if (!keys) continue
    checkSignedVersion(sigPath, version)
    const entry = {
      signature: readFileSync(sigPath, 'utf8').trim(),
      url: `https://github.com/${REPO}/releases/download/${tag}/${encodeURIComponent(asset)}`
    }
    for (const key of keys) platforms[key] = entry
  }
  if (Object.keys(platforms).length === 0) throw new Error('Nenhuma assinatura de pacote de atualização encontrada.')
  return { version, notes, pub_date: new Date().toISOString(), platforms }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [output, tag, notesPath, ...signatures] = process.argv.slice(2)
  if (!output || !tag || !notesPath || signatures.length === 0) {
    console.error('Uso: node scripts/updater-manifest.mjs <saída.json> <tag> <notas.md> <arquivo.sig>...')
    process.exit(1)
  }
  const manifest = updaterManifest({ version: tag.replace(/^v/, ''), tag, notes: readFileSync(notesPath, 'utf8'), signatures })
  writeFileSync(output, JSON.stringify(manifest, null, 2))
  console.log(`${output}: ${Object.keys(manifest.platforms).join(', ')}`)
}
