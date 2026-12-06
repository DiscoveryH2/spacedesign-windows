#!/usr/bin/env node
// 一次发两个平台：macOS dmg（通用架构，签名 + 公证 + staple）和 Windows 安装包，签好更新签名后建同一个 GitHub Release。
//
// macOS 正式链路（顺序不能换）：
//   electron-builder 出 dmg
//   → codesign --force --timestamp（Developer ID 单独签 dmg）
//   → xcrun notarytool submit --wait（钥匙串配置默认 spacedesign-notary，可用 NOTARY_PROFILE 改）
//   → xcrun stapler staple
//   → spctl -a -t open --context context:primary-signature 校验
//   → 以上全部成功后，才对最终 dmg 算 SDU1 Ed25519 签名生成 .dmg.sig。
//   staple 会改文件字节，所以更新签名必须最后做。
//
// Windows 安装包：release/ 里已经有 CI 打好的 SpaceDesign-<版本>-setup.exe 就直接用，没有就在本机打。
// Authenticode 证书只从 CSC_LINK / WIN_CSC_LINK（和对应密码）环境变量读，不写进仓库。
//
// 用法：
//   npm run release -- --dry-run                 打包并签名，不打 tag、不上传
//   npm run release -- --win-only --dry-run      只在 Windows 上打安装包并签更新签名，不碰 mac
//   npm run release -- --mac-only                只发 mac
//   npm run release -- --no-notarize             跳过 mac 的 codesign、公证、staple 和 Gatekeeper 校验
//                                                （本地测试用，产物不能发布）
//   npm run release                              正式发布：版本号读 package.json，说明读 CHANGELOG.md 里「## v版本号」一节
import { execFileSync, execSync, spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
process.chdir(root)

const PUBLIC_REPO = 'SpaceZephyr/space-design-releases'
const SIGNING_SERVICE = 'dev.space.SpaceDesign.license-signing'
const SIGNING_ACCOUNT = 'ed25519-private-key'
const NOTARY_PROFILE = process.env.NOTARY_PROFILE || 'spacedesign-notary'
const argv = process.argv.slice(2)
const dryRun = argv.includes('--dry-run')
const noNotarize = argv.includes('--no-notarize')
const skipWin = argv.includes('--mac-only')
const skipMac = argv.includes('--win-only')

function die(msg) { console.error(msg); process.exit(1) }
function run(cmd, env = {}) { execSync(cmd, { stdio: 'inherit', env: { ...process.env, ...env } }) }
/** POSIX shell 单引号转义，只用于 Mac 上带空格的路径和证书名 */
function shq(value) { return `'${String(value).replace(/'/g, "'\\''")}'` }

if (skipWin && skipMac) die('--mac-only 和 --win-only 不能同时用')
const buildMac = !skipMac
const buildWin = !skipWin
if (buildMac && process.platform !== 'darwin') {
  die('macOS 安装包要签名和公证，只能在 Mac 上打。只发 Windows 用 npm run release -- --win-only')
}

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

/** 解析 Ed25519 私钥：64 位 hex 种子、base64 的 32 字节种子、PEM 或 PKCS8 DER 都认 */
function decodeSigningKey(raw) {
  const text = String(raw ?? '').trim()
  if (!text) return null
  if (text.includes('BEGIN')) {
    try { return crypto.createPrivateKey(text) } catch { return null }
  }
  const seedDer = (seed) => Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed])
  if (/^[0-9a-f]{64}$/i.test(text)) {
    return crypto.createPrivateKey({ key: seedDer(Buffer.from(text, 'hex')), format: 'der', type: 'pkcs8' })
  }
  const buf = Buffer.from(text, 'base64')
  if (buf.length === 32) return crypto.createPrivateKey({ key: seedDer(buf), format: 'der', type: 'pkcs8' })
  try { return crypto.createPrivateKey({ key: buf, format: 'der', type: 'pkcs8' }) } catch { return null }
}

/**
 * 更新签名私钥：正式发布只从钥匙串取，非 Mac 上可用 SD_UPDATE_SIGNING_KEY 测试。
 * 试运行在没有私钥时用临时测试密钥，保证打包链路能走完，产物不能发布。
 */
function loadSigningKey() {
  const envKey = decodeSigningKey(process.env.SD_UPDATE_SIGNING_KEY)
  if (process.env.SD_UPDATE_SIGNING_KEY && !envKey) {
    die('SD_UPDATE_SIGNING_KEY 格式不对：要 64 位 hex、base64 的 32 字节种子，或 PEM / PKCS8')
  }
  if (envKey) return { key: envKey, source: 'SD_UPDATE_SIGNING_KEY', ephemeral: false }
  if (process.platform === 'darwin') {
    let out = null
    try {
      out = execFileSync('security', ['find-generic-password', '-s', SIGNING_SERVICE, '-a', SIGNING_ACCOUNT, '-w'], { encoding: 'utf8' }).trim()
    } catch {}
    if (out) {
      const raw = /^[0-9a-f]{64}$/i.test(out) ? Buffer.from(out, 'hex') : Buffer.from(out, 'binary')
      if (raw.length !== 32) die('钥匙串里的更新签名私钥格式不对')
      const der = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), raw])
      return { key: crypto.createPrivateKey({ key: der, format: 'der', type: 'pkcs8' }), source: '钥匙串', ephemeral: false }
    }
  }
  if (dryRun) {
    console.warn('没有找到更新签名私钥（钥匙串或 SD_UPDATE_SIGNING_KEY），试运行改用临时测试密钥。')
    console.warn('这个 .sig 只用来验证打包链路，不能发布。')
    return { key: crypto.generateKeyPairSync('ed25519').privateKey, source: '临时测试密钥', ephemeral: true }
  }
  die(`没有找到更新签名私钥。正式发布要在 Mac 钥匙串里放好 ${SIGNING_SERVICE}（第一次会弹授权），或在非 Mac 上设置 SD_UPDATE_SIGNING_KEY`)
}

/** 和 UpdateChecker.swift / updater.ts 同一格式：Ed25519("SDU1" + SHA-256(安装包))，Base64 */
function signFile(file, key) {
  const digest = crypto.createHash('sha256').update(fs.readFileSync(file)).digest()
  const sig = crypto.sign(null, Buffer.concat([Buffer.from('SDU1'), digest]), key).toString('base64')
  fs.writeFileSync(file + '.sig', sig)
  return file + '.sig'
}

/** 签名身份：CSC_NAME 优先，否则用 keychain 里第一个 Developer ID Application */
function findDeveloperId() {
  const fromEnv = String(process.env.CSC_NAME || '').trim()
  if (fromEnv) return fromEnv
  const out = execFileSync('security', ['find-identity', '-v', '-p', 'codesigning'], { encoding: 'utf8' })
  const ids = [...out.matchAll(/^\s*\d+\)\s+[0-9A-Fa-f]{40}\s+"([^"]+)"/gm)].map((m) => m[1])
  return ids.find((id) => id.startsWith('Developer ID Application:')) ?? null
}

function notarizeDmg(dmg) {
  console.log(`正在公证（钥匙串配置 ${NOTARY_PROFILE}，一般几分钟）…`)
  const r = spawnSync('xcrun', ['notarytool', 'submit', dmg, '--keychain-profile', NOTARY_PROFILE, '--wait'], { encoding: 'utf8' })
  if (r.stdout) process.stdout.write(r.stdout)
  if (r.stderr) process.stderr.write(r.stderr)
  if (r.error) die('公证工具没跑起来：' + r.error.message)
  if (r.status !== 0 || !/status:\s*Accepted/i.test(String(r.stdout ?? ''))) {
    die(`公证没通过。用 xcrun notarytool log <上面的 id> --keychain-profile ${NOTARY_PROFILE} 看原因。只是本地测试可以加 --no-notarize`)
  }
  console.log('公证通过')
}

function buildMacAssets(key) {
  const identity = noNotarize ? null : findDeveloperId()
  if (!noNotarize && !identity) {
    die('没有找到 Developer ID Application 证书。先装好证书或用 CSC_NAME 指定；只是本地测试可以加 --no-notarize')
  }
  const builderArgs = ['electron-builder', '--mac', '--universal', '--publish', 'never']
  const env = {}
  if (noNotarize) {
    builderArgs.push('-c.mac.notarize=false', '-c.mac.identity=null')
    env.CSC_IDENTITY_AUTO_DISCOVERY = 'false'
  } else {
    env.APPLE_KEYCHAIN_PROFILE = NOTARY_PROFILE
  }
  run('npx ' + builderArgs.join(' '), env)
  const dmg = path.join(root, 'release', `SpaceDesign-${version}.dmg`)
  if (!fs.existsSync(dmg)) die(`没有找到 ${dmg}`)

  if (noNotarize) {
    console.warn('--no-notarize：跳过 codesign、公证、staple 和 Gatekeeper 校验。这个 dmg 不能用于正式发布。')
  } else {
    // dmg 单独再签一次，--timestamp 是可验证的时间戳，公证和 Gatekeeper 都认
    run(`codesign --force --timestamp --sign ${shq(identity)} ${shq(dmg)}`)
    notarizeDmg(dmg)
    run(`xcrun stapler staple ${shq(dmg)}`)
    run(`spctl -a -t open --context context:primary-signature -v ${shq(dmg)}`)
    console.log('dmg 已签名、公证、staple 并通过 Gatekeeper 校验')
  }

  // 顺序：先完成所有会改字节的步骤，再对最终 dmg 算更新签名
  const sig = signFile(dmg, key)
  const fixed = path.join(root, 'release', 'SpaceDesign.dmg')
  fs.copyFileSync(dmg, fixed)
  return [dmg, sig, fixed]
}

function windowsAuthenticodeStatus(exe) {
  const shell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const ps = fs.existsSync(shell) ? shell : 'powershell.exe'
  return execFileSync(ps, ['-NoProfile', '-NonInteractive', '-Command', '(Get-AuthenticodeSignature -LiteralPath $env:SD_EXE).Status'], {
    encoding: 'utf8',
    env: { ...process.env, SD_EXE: exe }
  }).trim()
}

function buildWinAssets(key) {
  const exe = path.join(root, 'release', `SpaceDesign-${version}-setup.exe`)
  let builtHere = false
  if (!fs.existsSync(exe)) {
    builtHere = true
    run('npx electron-builder --win --x64 --publish never')
  }
  if (!fs.existsSync(exe)) die(`没有找到 ${exe}`)

  const hasCert = Boolean(process.env.WIN_CSC_LINK || process.env.CSC_LINK)
  if (builtHere && !hasCert) {
    const msg = '没有配置 CSC_LINK 或 WIN_CSC_LINK，这个 exe 没有 Authenticode 签名'
    if (!dryRun) die(msg + '，不能用于正式发布')
    console.warn(msg + '（试运行继续）')
  }
  // 正式发布在本机打 Windows 包时，再确认一次签名状态
  if (!dryRun && process.platform === 'win32') {
    const status = windowsAuthenticodeStatus(exe)
    if (status !== 'Valid') die(`Windows 安装包签名校验没通过（${status || '没有签名'}），不能发布`)
  }
  const sig = signFile(exe, key)
  const fixed = path.join(root, 'release', 'SpaceDesign-setup.exe')
  fs.copyFileSync(exe, fixed)
  return [exe, sig, fixed]
}

run('npx electron-vite build')

const { key, source, ephemeral } = loadSigningKey()
console.log(`更新签名私钥：${source}`)

const assets = []
if (buildMac) assets.push(...buildMacAssets(key))
if (buildWin) assets.push(...buildWinAssets(key))

console.log('\n已打包并签名：')
for (const a of assets) console.log('  ' + path.relative(root, a))
if (ephemeral) console.log('注意：.sig 用的是临时测试密钥，不能发布。')

if (dryRun) {
  console.log('\n试运行结束，没有打 tag，也没有上传\n---- 版本说明 ----\n' + notes)
  process.exit(0)
}

run(`git tag -a ${tag} -m "SpaceDesign ${tag}"`)
run(`git push origin ${tag}`)
const notesFile = path.join(root, 'release', 'notes.md')
fs.writeFileSync(notesFile, notes)
execFileSync('gh', ['release', 'create', tag, ...assets, '--repo', PUBLIC_REPO, '--title', `SpaceDesign ${version}`, '--notes-file', notesFile], { stdio: 'inherit' })
console.log(`已发布：https://github.com/${PUBLIC_REPO}/releases/tag/${tag}`)
