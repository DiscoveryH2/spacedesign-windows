#!/usr/bin/env node
// 冒烟测试：逐页启动 App，用 CDP 截图并收集渲染层异常，确认每个主页面都能渲染。
// 用法：node scripts/smoke.mjs [--keep]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const electron = require('electron')
const keep = process.argv.includes('--keep')
const routes = ['featured', 'styles', 'design', 'design-new', 'docs', 'docs-new', 'docs-templates', 'settings']
const shotsRoot = path.join(root, '.tmp', 'smoke')
fs.rmSync(shotsRoot, { recursive: true, force: true })
fs.mkdirSync(shotsRoot, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failed = 0

async function shot(route, index) {
  const port = 9440 + index
  const data = fs.mkdtempSync(path.join(os.tmpdir(), `sd-smoke-${route}-`))
  const env = { ...process.env, SPACEDESIGN_ROOT: data, SD_ROUTE: route }
  delete env.ELECTRON_RUN_AS_NODE
  const child = spawn(electron, ['.', `--remote-debugging-port=${port}`], { cwd: root, env, windowsHide: true })
  let list = []
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/list`); list = await r.json(); if (list.some((t) => t.type === 'page')) break } catch {}
    await sleep(250)
  }
  const page = list.find((t) => t.type === 'page')
  if (!page) { console.log(`FAIL ${route} no page target`); failed++; try { child.kill() } catch {}; return }
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  let id = 0
  const pending = new Map()
  const errors = []
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id) }
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails?.text ?? 'exception')
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push('console: ' + msg.params.args.map((a) => a.value ?? a.description).join(' '))
  }
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
  await new Promise((r) => { ws.onopen = r })
  await send('Runtime.enable')
  let textLen = 0
  for (let i = 0; i < 40; i++) {
    await sleep(400)
    const text = await send('Runtime.evaluate', { expression: 'document.body.innerText.length', returnByValue: true })
    textLen = text?.result?.value ?? 0
    if (textLen > 150) break
  }
  await sleep(600)
  const img = await send('Page.captureScreenshot', { format: 'png' })
  const file = path.join(shotsRoot, `${route}.png`)
  if (img?.data) fs.writeFileSync(file, Buffer.from(img.data, 'base64'))
  const size = fs.existsSync(file) ? fs.statSync(file).size : 0
  const good = size > 15000 && textLen > 20 && errors.length === 0
  console.log(`${good ? 'PASS' : 'FAIL'} ${route} text=${textLen} png=${size}${errors.length ? ' errors=' + errors.join(' | ').slice(0, 300) : ''}`)
  if (!good) failed++
  try { ws.close() } catch {}
  try { child.kill() } catch {}
  if (!keep) fs.rmSync(data, { recursive: true, force: true })
  await sleep(300)
}

for (let i = 0; i < routes.length; i++) await shot(routes[i], i)
console.log(`\n截图目录：${shotsRoot}`)
if (failed) { console.error(`SMOKE FAILED ${failed}/${routes.length}`); process.exit(1) }
console.log(`SMOKE OK ${routes.length}/${routes.length}`)
