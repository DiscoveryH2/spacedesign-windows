// 把本机 SpaceDesign 数据目录里的内置素材复制成 Windows 版首启种子（只复制内置项，不动用户自建内容）
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

const src = process.env.SD_SEED_SOURCE || path.join(os.homedir(), 'Documents', 'SpaceDesign')
const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(here, '..', 'resources', 'seed')

function ensure(dir) { fs.mkdirSync(dir, { recursive: true }) }
function copy(file, destDir) {
  if (!fs.existsSync(file)) return false
  ensure(destDir)
  fs.copyFileSync(file, path.join(destDir, path.basename(file)))
  return true
}

let counts = { styles: 0, elements: 0, inspirations: 0, templates: 0 }

for (const slug of fs.readdirSync(path.join(src, 'styles'))) {
  const dir = path.join(src, 'styles', slug)
  const metaPath = path.join(dir, 'meta.json')
  if (!fs.existsSync(metaPath)) continue
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
  if (!meta.isBuiltIn) continue
  const dest = path.join(out, 'styles', slug)
  if (copy(path.join(dir, 'DESIGN.md'), dest) & copy(path.join(dir, 'preview.html'), dest) & copy(metaPath, dest)) counts.styles++
}

for (const slug of fs.readdirSync(path.join(src, 'library', 'elements'))) {
  const dir = path.join(src, 'library', 'elements', slug)
  const dest = path.join(out, 'library', 'elements', slug)
  const ok = copy(path.join(dir, 'ELEMENT.md'), dest) & copy(path.join(dir, 'preview.html'), dest)
  if (ok) counts.elements++
}

for (const slug of fs.readdirSync(path.join(src, 'library', 'inspirations'))) {
  const dir = path.join(src, 'library', 'inspirations', slug)
  if (!fs.statSync(dir).isDirectory()) continue
  const dest = path.join(out, 'library', 'inspirations', slug)
  let ok = copy(path.join(dir, 'REFERENCE.md'), dest)
  copy(path.join(dir, 'thumb.png'), dest)
  copy(path.join(dir, 'favicon.png'), dest)
  if (ok) counts.inspirations++
}

for (const slug of fs.readdirSync(path.join(src, 'doc-templates'))) {
  const dir = path.join(src, 'doc-templates', slug)
  if (!fs.statSync(dir).isDirectory()) continue
  const metaPath = path.join(dir, 'meta.json')
  if (!fs.existsSync(metaPath)) continue
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
  if (!meta.isBuiltIn) continue
  const dest = path.join(out, 'doc-templates', slug)
  const ok = copy(path.join(dir, 'template.md'), dest) & copy(metaPath, dest)
  if (ok) counts.templates++
}

copy(path.join(src, 'inspiration-feed', 'feed.json'), path.join(out, 'inspiration-feed'))
console.log('seed ready:', counts)
