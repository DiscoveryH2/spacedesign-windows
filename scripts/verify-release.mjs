#!/usr/bin/env node
// 发布前校验：检查 Windows 安装包、便携包、更新签名与固定名副本。
// 用法：
//   node scripts/verify-release.mjs            校验 Windows 产物（默认）
//   node scripts/verify-release.mjs --with-mac 额外校验 macOS dmg（需要在 Mac 上跑）
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const release = path.join(root, 'release')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const version = pkg.version
const withMac = process.argv.includes('--with-mac')
const PUBLIC_KEY = 'zI57FGO+TRHQm8Gyni0xGyo7s3mI97J7woz8VHv7xJg='
let failed = 0
const ok = (cond, what, detail = '') => {
  if (cond) console.log('PASS', what, detail)
  else { failed++; console.error('FAIL', what, detail) }
}
const warn = (what) => console.log('WARN', what)

function ed25519(raw) {
  const der = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(raw, 'base64')])
  return crypto.createPublicKey({ key: der, format: 'der', type: 'spki' })
}
function verifySig(file, sigFile) {
  try {
    const digest = crypto.createHash('sha256').update(fs.readFileSync(file)).digest()
    const sig = Buffer.from(fs.readFileSync(sigFile, 'utf8').trim(), 'base64')
    return crypto.verify(null, Buffer.concat([Buffer.from('SDU1', 'utf8'), digest]), ed25519(PUBLIC_KEY), sig)
  } catch { return false }
}
const file = (f) => path.join(release, f)
const exists = (f) => fs.existsSync(file(f))
const size = (f) => fs.statSync(file(f)).size
const mb = (f) => (size(f) / 1048576).toFixed(1) + ' MB'

console.log(`校验 SpaceDesign ${version} Windows 发布产物：${release}\n`)
ok(fs.existsSync(release), 'release 目录存在')

// 安装包：MSI 是 Windows 正式包；NSIS setup.exe 在有签名证书的机器上也可以出
const msi = `SpaceDesign-${version}.msi`
const nsis = `SpaceDesign-${version}-setup.exe`
const portable = `SpaceDesign-${version}-portable.exe`
ok(exists(msi) || exists(nsis), '安装包存在（MSI 或 NSIS）', exists(msi) ? msi : exists(nsis) ? nsis : '都没有')
if (exists(msi)) {
  ok(size(msi) > 50 * 1024 * 1024, 'MSI 体积正常', mb(msi))
  checkMsi(msi)
}
if (exists(nsis)) {
  ok(size(nsis) > 50 * 1024 * 1024, 'NSIS 安装包体积正常', mb(nsis))
  if (exists(`${nsis}.sig`)) {
    ok(verifySig(file(nsis), file(`${nsis}.sig`)), 'NSIS 更新签名 SDU1 验签通过')
  } else {
    warn('NSIS 没有 .sig，App 内更新会退化为浏览器下载')
  }
  if (exists('SpaceDesign-setup.exe')) {
    const a = crypto.createHash('sha256').update(fs.readFileSync(file(nsis))).digest('hex')
    const b = crypto.createHash('sha256').update(fs.readFileSync(file('SpaceDesign-setup.exe'))).digest('hex')
    ok(a === b, 'NSIS 固定名副本哈希一致')
  }
}
if (exists(portable)) {
  ok(size(portable) > 50 * 1024 * 1024, '便携版体积正常', mb(portable))
  warn('便携版未签名，只适合内测分发；正式版用 MSI')
}
if (!exists(msi) && !exists(nsis)) failed++

function checkMsi(name) {
  // 不安装，只读 MSI 摘要信息：ProductName、版本、厂商
  try {
    const ps = `$i=New-Object -ComObject WindowsInstaller.Installer; $db=$i.GetType().InvokeMember('OpenDatabase','InvokeMethod',$null,$i,@('${file(name).replace(/'/g, "''")}',0)); $v=$db.GetType().InvokeMember('SummaryInformation','GetProperty',$null,$db,@(0)); $out=@(); foreach($p in 2,3,4,5,7){ $out += $v.GetType().InvokeMember('Property','GetProperty',$null,$v,@($p)) }; $out -join '|'`
    const raw = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8' }).trim()
    const parts = raw.split('|')
    const subject = parts[1] ?? ''
    const author = parts[2] ?? ''
    ok(/SpaceDesign/.test(subject) || /SpaceDesign/.test(raw), 'MSI 产品名正确', subject)
    ok(/SpaceZephyr/.test(author), 'MSI 厂商正确', author)
    ok(name.includes(version), 'MSI 文件名包含版本号', name)
  } catch (e) {
    warn('MSI 元数据读取失败（不影响安装）：' + String(e.message).slice(0, 100))
  }
}

if (withMac) {
  const dmg = `SpaceDesign-${version}.dmg`
  const dmgFixed = 'SpaceDesign.dmg'
  for (const f of [dmg, `${dmg}.sig`, dmgFixed]) ok(exists(f), `macOS 产物存在 ${f}`)
  if (exists(dmg) && exists(`${dmg}.sig`)) ok(verifySig(file(dmg), file(`${dmg}.sig`)), 'macOS 更新签名 SDU1 验签通过')
  if (exists(dmg) && exists(dmgFixed)) {
    const a = crypto.createHash('sha256').update(fs.readFileSync(file(dmg))).digest('hex')
    const b = crypto.createHash('sha256').update(fs.readFileSync(file(dmgFixed))).digest('hex')
    ok(a === b, 'macOS 固定名副本哈希一致')
  }
}

console.log('\n说明：MSI 未做 Authenticode 签名时 SmartScreen 会提示；签名后把 .msi 一起发布即可。')
console.log(failed ? `\nRELEASE CHECK FAILED ${failed} 项` : '\nRELEASE CHECK OK')
process.exit(failed ? 1 : 0)
