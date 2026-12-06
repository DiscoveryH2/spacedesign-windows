#!/usr/bin/env node
// 一次发两个平台：macOS dmg（通用架构，签名 + 公证）和 Windows 安装包，签好更新签名后建同一个 GitHub Release。
// 只能在作者的 Mac 上跑：更新签名的私钥在钥匙串 dev.space.SpaceDesign.license-signing（和激活码同一把），
// 公证用钥匙串里的 notarytool 配置（默认 spacedesign-notary，与原生版 release.sh 相同）。
//
// 用法：
//   npm run release -- --dry-run     只打包和签名，不打 tag、不上传
//   npm run release                  正式发布：版本号读 package.json，说明读 CHANGELOG.md 里「## v版本号」一节
//
// Windows 安装包：如果 release/ 里已经有 CI 打好的 SpaceDesign-<版本>-setup.exe（从 Actions 下载），直接用；
// 没有就在本机交叉打包。
import { execFileSync, execSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
process.chdir(root)

const PUBLIC_REPO = 'SpaceZephyr/space-design-releases'
const SIGNING_SERVICE = 'dev.space.SpaceDesign.license-signing'
const SIGNING_ACCOUNT = 'ed25519-private-key'
const dryRun = process.argv.includes('--dry-run')
const skipWin = process.argv.includes('--mac-only')
const skipMac = process.argv.includes('--win-only')

function die(msg) { console.error(msg); process.exit(1) }
function run(cmd, env = {}) { execSync(cmd, { stdio: 'inherit', env: { ...process.env, ...env } }) }

if (process.platform !== 'darwin') die('发布要在 Mac 上跑：macOS 安装包要签名和公证，更新签名的私钥在钥匙串里')

const version = JSON.parse(fs.readFileSync('package.json', 'utf8')).version
const tag = `v${version}`
const changelog = fs.existsSync('CHANGELOG.md') ? fs.readFileSync('CHANGELOG.md', 'utf8') : ''
const notes = (() => {
  const lines = changelog.split('\n')
  const start = lines.findIndex((l) => l.trim() === `## ${tag}`)
  if (start < 0) return ''
  const rest = lines.slice(start + 1)
  const end = rest.findIndex((l) => l.startsWith('## '))
  return (end < 0 ? rest : rest.slice(0, end)).join('\n').trim()
})()
if (!notes) die(`CHANGELOG.md 里没有「## ${tag}」这一节，先写好更新说明`)

if (!dryRun) {
  if (execSync('git status --porcelain').toString().trim()) die('还有没提交的改动，先提交再发布')
  try { execSync(`git rev-parse ${tag}`, { stdio: 'ignore' }); die(`${tag} 已经存在，改一下 package.json 的 version 再发布`) } catch {}
}

/** 从钥匙串取签名私钥，只放内存。security -w 对二进制数据输出十六进制 */
function loadSigningKey() {
  let out
  try {
    out = execFileSync('security', ['find-generic-password', '-s', SIGNING_SERVICE, '-a', SIGNING_ACCOUNT, '-w'], { encoding: 'utf8' }).trim()
  } catch {
    die(`钥匙串里没有找到签名私钥（${SIGNING_SERVICE}）。第一次可能会弹钥匙串授权，点「允许」后重试`)
  }
  const raw = /^[0-9a-f]{64}$/i.test(out) ? Buffer.from(out, 'hex') : Buffer.from(out, 'binary')
  if (raw.length !== 32) die('签名私钥格式不对')
  const der = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), raw])
  return crypto.createPrivateKey({ key: der, format: 'der', type: 'pkcs8' })
}

/** 和 UpdateChecker.swift / updater.ts 同一格式：Ed25519("SDU1" + SHA-256(安装包))，Base64 */
function signFile(file, key) {
  const digest = crypto.createHash('sha256').update(fs.readFileSync(file)).digest()
  const sig = crypto.sign(null, Buffer.concat([Buffer.from('SDU1'), digest]), key).toString('base64')
  fs.writeFileSync(file + '.sig', sig)
  return file + '.sig'
}

run('npx electron-vite build')

const out = path.join(root, 'release')
const assets = []
const key = loadSigningKey()

if (!skipMac) {
  run('npx electron-builder --mac --universal --publish never', {
    APPLE_KEYCHAIN_PROFILE: process.env.NOTARY_PROFILE || 'spacedesign-notary'
  })
  const dmg = path.join(out, `SpaceDesign-${version}.dmg`)
  if (!fs.existsSync(dmg)) die(`没有找到 ${dmg}`)
  execFileSync('spctl', ['-a', '-t', 'open', '--context', 'context:primary-signature', '-v', dmg], { stdio: 'inherit' })
  const fixed = path.join(out, 'SpaceDesign.dmg')
  fs.copyFileSync(dmg, fixed)
  assets.push(dmg, signFile(dmg, key), fixed)
}

if (!skipWin) {
  const exe = path.join(out, `SpaceDesign-${version}-setup.exe`)
  if (!fs.existsSync(exe)) run('npx electron-builder --win --x64 --publish never')
  if (!fs.existsSync(exe)) die(`没有找到 ${exe}`)
  const fixed = path.join(out, 'SpaceDesign-setup.exe')
  fs.copyFileSync(exe, fixed)
  assets.push(exe, signFile(exe, key), fixed)
}

console.log('\n已打包并签名：')
for (const a of assets) console.log('  ' + path.relative(root, a))

if (dryRun) {
  console.log('\n试运行结束，没有打 tag，也没有上传\n---- 版本说明 ----\n' + notes)
  process.exit(0)
}

run(`git tag -a ${tag} -m "SpaceDesign ${tag}"`)
run(`git push origin ${tag}`)
const notesFile = path.join(out, 'notes.md')
fs.writeFileSync(notesFile, notes)
execFileSync('gh', ['release', 'create', tag, ...assets, '--repo', PUBLIC_REPO, '--title', `SpaceDesign ${version}`, '--notes-file', notesFile], { stdio: 'inherit' })
console.log(`已发布：https://github.com/${PUBLIC_REPO}/releases/tag/${tag}`)
