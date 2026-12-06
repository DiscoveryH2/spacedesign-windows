#!/usr/bin/env node
// 把 Windows 发布产物整理到一个目录：安装包、便携包、压缩包、SHA256 和更新说明。
// 用法：node scripts/stage-release.mjs
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const version = pkg.version
const release = path.join(root, 'release')
const out = path.join(release, `SpaceDesign-${version}-windows`)
const wanted = [
  `SpaceDesign-${version}.msi`,
  `SpaceDesign-${version}-portable.exe`,
  `SpaceDesign-${version}-setup.zip`
]
const found = wanted.filter((f) => fs.existsSync(path.join(release, f)))
if (!found.length) {
  console.error('release 目录里没有可发布的 Windows 产物，先跑 npm run pack:win:msi / pack:win:portable')
  process.exit(1)
}
fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(out, { recursive: true })

const hashes = []
for (const name of found) {
  const src = path.join(release, name)
  fs.copyFileSync(src, path.join(out, name))
  const hash = crypto.createHash('sha256').update(fs.readFileSync(src)).digest('hex')
  hashes.push(`${hash}  ${name}`)
  console.log('COPY', name, `${(fs.statSync(src).size / 1048576).toFixed(1)} MB`)
}
fs.writeFileSync(path.join(out, 'SHA256SUMS.txt'), hashes.join('\n') + '\n')

// 更新说明取 CHANGELOG 里对应的 ## v版本号 一节
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
const lines = changelog.split('\n')
const start = lines.findIndex((l) => l.trim() === `## v${version}`)
let notes = ''
if (start >= 0) {
  const rest = lines.slice(start + 1)
  const end = rest.findIndex((l) => l.startsWith('## '))
  notes = (end < 0 ? rest : rest.slice(0, end)).join('\n').trim()
}
fs.writeFileSync(path.join(out, 'RELEASE-NOTES.md'), `# SpaceDesign ${version}（Windows）\n\n${notes || '见 CHANGELOG.md'}\n\n## 安装\n\n1. 有 MSI 就双击安装；没有 MSI 时解压 zip，双击 SpaceDesign.exe。\n2. 未签名版本会被 SmartScreen 提示，点「更多信息」再「仍要运行」。\n3. 数据目录在 %USERPROFILE%\\Documents\\SpaceDesign，可用 SPACEDESIGN_ROOT 指定到别处。\n\n## 校验\n\n\`\`\`\nSHA256SUMS.txt 里是每个产物的 SHA-256\n\`\`\`\n`)

console.log(`\n发布目录：${out}`)
console.log(fs.readFileSync(path.join(out, 'SHA256SUMS.txt'), 'utf8').trim())
