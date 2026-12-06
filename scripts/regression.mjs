#!/usr/bin/env node
// 回归测试：数据格式、seed 内容、Electron 自检、MCP 工具。发布前必须全绿。
// 用法：
//   node scripts/regression.mjs           跑全部
//   node scripts/regression.mjs --quick   只查 seed 与数据格式，不启动 Electron
//   node scripts/regression.mjs --allow-missing  移植过程中允许功能尚未落地
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const quick = process.argv.includes('--quick')
const allowMissing = process.argv.includes('--allow-missing')
const electron = require('electron')

let passed = 0
const failures = []
function ok(cond, what) {
  if (cond) { passed++; return true }
  failures.push(what)
  console.error('FAIL', what)
  return false
}
function section(name) { console.log(`\n# ${name}`) }

const ISO_NO_MS = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/

function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return null }
}

// ---------- seed ----------
section('seed 内容')
const seed = path.join(root, 'resources', 'seed')
const styleDirs = fs.existsSync(path.join(seed, 'styles'))
  ? fs.readdirSync(path.join(seed, 'styles')).filter((n) => fs.statSync(path.join(seed, 'styles', n)).isDirectory())
  : []
const elementDirs = fs.existsSync(path.join(seed, 'library', 'elements'))
  ? fs.readdirSync(path.join(seed, 'library', 'elements')).filter((n) => fs.statSync(path.join(seed, 'library', 'elements', n)).isDirectory())
  : []
const templateDirs = fs.existsSync(path.join(seed, 'doc-templates'))
  ? fs.readdirSync(path.join(seed, 'doc-templates')).filter((n) => fs.statSync(path.join(seed, 'doc-templates', n)).isDirectory())
  : []

ok(styleDirs.length >= 65 || allowMissing, `seed 风格至少 65 套（实际 ${styleDirs.length}）`)
ok(elementDirs.length >= 92 || allowMissing, `seed 元素至少 92 个（实际 ${elementDirs.length}）`)
ok(templateDirs.length >= 4, `seed 文档模板至少 4 个（实际 ${templateDirs.length}）`)

const retired = new Set(['arco-design-web', 'tdesign-web', 'linear-dark-web', 'editorial-warm-web', 'stripe-fintech-web', 'vercel-mono-web', 'supabase-dark-web', 'tdesign-mobile-app', 'perplexity-ai-app', 'notion-notes-app', 'raycast-dark-app', 'arc-browser-app'])
const leaked = styleDirs.filter((s) => retired.has(s))
ok(leaked.length === 0, `seed 不包含已下架风格（发现 ${leaked.join(',') || '无'}）`)

let badStyle = 0
for (const slug of styleDirs) {
  const dir = path.join(seed, 'styles', slug)
  const meta = readJSON(path.join(dir, 'meta.json'))
  if (!meta || meta.slug !== slug || typeof meta.name !== 'string' || !Array.isArray(meta.palette)) { badStyle++; continue }
  if ('updated' in meta && meta.updated && !ISO_NO_MS.test(meta.updated)) badStyle++
  if (!fs.existsSync(path.join(dir, 'DESIGN.md')) || fs.statSync(path.join(dir, 'DESIGN.md')).size < 200) badStyle++
  if (!fs.existsSync(path.join(dir, 'preview.html'))) badStyle++
}
ok(badStyle === 0 || allowMissing, `风格卡结构完整（异常 ${badStyle}）`)

let badEl = 0
for (const slug of elementDirs) {
  const dir = path.join(seed, 'library', 'elements', slug)
  const md = path.join(dir, 'ELEMENT.md')
  if (!fs.existsSync(md) || fs.readFileSync(md, 'utf8').length < 100) badEl++
  if (!fs.existsSync(path.join(dir, 'preview.html'))) badEl++
}
ok(badEl === 0 || allowMissing, `元素结构完整（异常 ${badEl}）`)

const feed = readJSON(path.join(seed, 'inspiration-feed', 'feed.json'))
ok(!!feed && Array.isArray(feed.items), '灵感 feed 可解析')
if (feed) {
  ok(feed.items.length >= 500, `灵感条目不少于 500（实际 ${feed.items.length}）`)
  const base = String(feed.mediaBaseUrl || '')
  ok(!base.includes('r2.dev') || allowMissing, `feed 媒体域名已换主域名（当前 ${base}）`)
}

// ---------- Electron 自检 ----------
function runElectron(args, env, timeoutMs) {
  return new Promise((resolve) => {
    const clean = { ...process.env, ...env }
    delete clean.ELECTRON_RUN_AS_NODE
    const child = spawn(electron, args, { cwd: root, env: clean, windowsHide: true })
    let out = '', err = ''
    child.stdout.on('data', (d) => { out += d })
    child.stderr.on('data', (d) => { err += d })
    const timer = setTimeout(() => { try { child.kill() } catch {} }, timeoutMs)
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, out, err }) })
  })
}

if (!quick) {
  section('Electron 数据层自检')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-regression-'))
  const run = await runElectron(['.'], { SPACEDESIGN_ROOT: tmp, SD_SELFTEST: '1' }, 120000)
  ok(run.code === 0, `自检退出码 0（实际 ${run.code}）`)
  ok(/SELFTEST OK/.test(run.out), `自检输出 SELFTEST OK${run.err ? ' :: ' + run.err.slice(-400) : ''}`)

  if (run.code === 0) {
    const protoDirs = fs.readdirSync(path.join(tmp, 'prototypes')).filter((n) => fs.statSync(path.join(tmp, 'prototypes', n)).isDirectory())
    const docDirs = fs.readdirSync(path.join(tmp, 'docs')).filter((n) => fs.statSync(path.join(tmp, 'docs', n)).isDirectory())
    const protoDir = protoDirs.find((n) => readJSON(path.join(tmp, 'prototypes', n, 'meta.json'))?.title === '自检设计') ?? protoDirs[0]
    const docDir = docDirs.find((n) => readJSON(path.join(tmp, 'docs', n, 'meta.json'))?.title === '自检文档') ?? docDirs[0]
    const pm = readJSON(path.join(tmp, 'prototypes', protoDir, 'meta.json'))
    const dm = readJSON(path.join(tmp, 'docs', docDir, 'meta.json'))
    ok(!!pm && ISO_NO_MS.test(pm.created) && ISO_NO_MS.test(pm.updated), '设计 meta 时间不带毫秒')
    ok(!!dm && ['templateSlug', 'templateName', 'scope', 'created', 'updated'].every((k) => k in dm), '文档 meta 含原生字段')
    ok(!!dm && ISO_NO_MS.test(dm.updated), '文档 meta 时间不带毫秒')
    const docPrompt = fs.readFileSync(path.join(tmp, 'docs', docDir, 'prompt.md'), 'utf8')
    ok(docPrompt.startsWith('# 自检文档'), '文档 prompt 第一行是一级标题')
    ok(/不用破折号|不使用破折号/.test(docPrompt), '文档 prompt 含破折号规则')
    ok(/填写说明/.test(docPrompt) && /待确认问题/.test(docPrompt), '文档 prompt 含填写说明与待确认问题规则')
    const tpls = fs.readdirSync(path.join(tmp, 'doc-templates')).filter((n) => fs.statSync(path.join(tmp, 'doc-templates', n)).isDirectory())
    ok(tpls.length >= 4, `文档模板至少 4 个（实际 ${tpls.length}）`)
    ok(fs.existsSync(path.join(tmp, 'styles')), '数据目录已初始化 styles')
  }

  section('MCP 工具')
  const mcpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-mcp-'))
  const mcp = await new Promise((resolve) => {
    const clean = { ...process.env, SPACEDESIGN_ROOT: mcpRoot }
    delete clean.ELECTRON_RUN_AS_NODE
    const child = spawn(electron, ['.', '--mcp'], { cwd: root, env: clean, windowsHide: true })
    let buf = ''
    const replies = []
    const done = (r) => { clearTimeout(timer); try { child.kill() } catch {}; resolve(r) }
    const timer = setTimeout(() => done({ replies, timeout: true }), 30000)
    child.stdout.on('data', (d) => {
      buf += d
      for (;;) {
        const i = buf.indexOf('\n')
        if (i < 0) break
        const line = buf.slice(0, i).trim()
        buf = buf.slice(i + 1)
        if (!line) continue
        try { replies.push(JSON.parse(line)) } catch {}
        if (replies.some((r) => r.id === 2)) return done({ replies })
      }
    })
    child.on('error', () => done({ replies, error: true }))
    const send = (o) => child.stdin.write(JSON.stringify(o) + '\n')
    send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'regression', version: '1' } } })
    send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })
  })
  const toolsReply = mcp.replies.find((r) => r.id === 2)
  const names = (toolsReply?.result?.tools ?? []).map((t) => t.name)
  const mustRead = ['list_styles', 'get_style', 'list_prototypes', 'get_prototype', 'list_docs', 'get_doc']
  const mustWrite = ['create_prototype', 'revise_prototype', 'add_page', 'create_doc']
  ok(mustRead.every((n) => names.includes(n)), `MCP 读工具齐全（有 ${names.join(',')}）`)
  ok(mustWrite.every((n) => names.includes(n)) || allowMissing, `MCP 写工具齐全（缺 ${mustWrite.filter((n) => !names.includes(n)).join(',') || '无'}）`)
}

console.log(`\n通过 ${passed} 项，失败 ${failures.length} 项`)
if (failures.length) {
  console.error('失败：\n- ' + failures.join('\n- '))
  process.exit(1)
}
console.log('REGRESSION OK')
