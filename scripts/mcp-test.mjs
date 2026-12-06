#!/usr/bin/env node
// MCP 写工具回归测试（Wave B2）：用临时数据目录启动 `electron . --mcp`，按「一句话让 Agent 画原型/加页/写文档」的
// 真实顺序走一遍 initialize、tools/list、create_prototype、get_prototype、add_page、create_doc、prompts/list，
// 顺带验证模糊匹配、免费额度、会话文件与 history。
//
// 用法：
//   node scripts/mcp-test.mjs           跑完删掉临时数据目录
//   node scripts/mcp-test.mjs --keep    保留数据目录，方便打开看生成的文件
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
const styleSlug = 'linear-site-web'

let passed = 0
const failures = []
function ok(condition, what) {
  if (condition) {
    passed += 1
    console.log(`  ok  ${what}`)
  } else {
    failures.push(what)
    console.error(`  FAIL ${what}`)
  }
}
function section(name) {
  console.log(`\n# ${name}`)
}
function readJSON(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}
function writeText(file) {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return ''
  }
}

const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-mcp-test-'))
// 预置 205 条旧记录，验证 history 只保留最近 200 条
fs.mkdirSync(path.join(dataRoot, '.mcp'), { recursive: true })
fs.writeFileSync(path.join(dataRoot, '.mcp', 'history.json'), JSON.stringify(
  Array.from({ length: 205 }, () => ({ tool: 'old', at: '2026-01-01T00:00:00Z', ok: true }))
))
const env = { ...process.env, SPACEDESIGN_ROOT: dataRoot }
// 在 Electron 里跑 Node 时这个变量是 1，会让 electron.exe 不启动 App
delete env.ELECTRON_RUN_AS_NODE

const child = spawn(electron, ['.', '--mcp'], {
  cwd: root,
  env,
  windowsHide: true,
  stdio: ['pipe', 'pipe', 'pipe']
})

let stderrText = ''
child.stderr.setEncoding('utf8')
child.stderr.on('data', (chunk) => { stderrText += chunk })

let nextId = 1
let stdoutBuffer = ''
const waiters = new Map()
const unexpectedLines = []

child.stdout.setEncoding('utf8')
child.stdout.on('data', (chunk) => {
  stdoutBuffer += chunk
  for (;;) {
    const index = stdoutBuffer.indexOf('\n')
    if (index < 0) break
    const line = stdoutBuffer.slice(0, index).trim()
    stdoutBuffer = stdoutBuffer.slice(index + 1)
    if (!line) continue
    let message
    try {
      message = JSON.parse(line)
    } catch {
      unexpectedLines.push(line)
      continue
    }
    const waiter = message?.id !== undefined ? waiters.get(message.id) : null
    if (!waiter) continue
    waiters.delete(message.id)
    clearTimeout(waiter.timer)
    waiter.resolve(message)
  }
})

function send(message) {
  child.stdin.write(JSON.stringify(message) + '\n')
}

function request(method, params = {}, timeoutMs = 20000) {
  const id = nextId++
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      waiters.delete(id)
      reject(new Error(`请求超时：${method}`))
    }, timeoutMs)
    waiters.set(id, { resolve, timer })
    send({ jsonrpc: '2.0', id, method, params })
  })
}

function notify(method, params = {}) {
  send({ jsonrpc: '2.0', method, params })
}

function tool(name, args = {}) {
  return request('tools/call', { name, arguments: args })
}

function textOf(response) {
  return response?.result?.content?.[0]?.text ?? ''
}

function isError(response) {
  return response?.result?.isError === true
}

function dirsIn(parent) {
  try {
    return fs.readdirSync(parent).filter((name) => {
      try { return fs.statSync(path.join(parent, name)).isDirectory() } catch { return false }
    })
  } catch {
    return []
  }
}

let exitCode = null

try {
  section('initialize')
  const init = await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'mcp-test', version: '0.0.1' }
  })
  ok(init.result?.protocolVersion === '2025-06-18', '返回请求的协议版本')
  ok(init.result?.serverInfo?.name === 'spacedesign', 'serverInfo.name 是 spacedesign')
  ok(!!init.result?.capabilities?.tools && !!init.result?.capabilities?.prompts, '声明 tools 与 prompts 能力')
  ok(typeof init.result?.instructions === 'string' && init.result.instructions.includes('create_prototype'),
    '返回中文总说明 instructions')
  notify('notifications/initialized')

  const sessionDir = path.join(dataRoot, '.mcp', 'sessions')
  const sessionFile = path.join(sessionDir, `${child.pid}.json`)
  ok(fs.existsSync(sessionFile), '启动时写入 .mcp/sessions/<pid>.json')
  const session = readJSON(sessionFile)
  ok(session?.pid === child.pid, '会话记录 pid')
  ok(session?.client === 'mcp-test', '会话记录客户端名')
  ok(!Number.isNaN(Date.parse(session?.startedAt ?? '')), '会话记录 ISO 启动时间')
  ok(dirsIn(path.join(dataRoot, 'styles')).length >= 65, `临时数据目录已铺开风格卡（${dirsIn(path.join(dataRoot, 'styles')).length}）`)

  section('tools/list')
  const list = await request('tools/list')
  const tools = Array.isArray(list.result?.tools) ? list.result.tools : []
  const names = tools.map((entry) => entry.name)
  const required = [
    'create_prototype', 'get_prototype', 'revise_prototype', 'add_page', 'list_prototypes',
    'create_doc', 'get_doc', 'list_docs', 'get_style', 'list_styles',
    'get_element', 'list_elements', 'get_inspiration'
  ]
  ok(required.every((name) => names.includes(name)), `13 个工具齐全（有 ${names.join(',')}）`)
  ok(names.length === required.length, `工具数量为 ${required.length}（实际 ${names.length}）`)
  ok(tools.every((entry) => typeof entry.title === 'string' && typeof entry.description === 'string' &&
    entry.description.length > 5 && entry.inputSchema?.type === 'object'), '每个工具都有 title、中文说明和 inputSchema')

  section('create_prototype（按 slug）')
  const created = await tool('create_prototype', {
    requirement: '做一个会员中心页面，展示等级、积分和兑换入口',
    style: styleSlug
  })
  ok(!isError(created), '第一次新建原型成功')
  const createText = textOf(created)
  ok(createText.includes('已在 SpaceDesign 新建原型'), '返回「已新建」说明')
  const protoId = createText.match(/ID[：:]\s*`?([^`\s]+)`?/)?.[1]
  ok(!!protoId, `返回原型 ID（${protoId ?? '无'}）`)
  const protoDir = path.join(dataRoot, 'prototypes', protoId ?? '-')
  ok(fs.existsSync(protoDir), '磁盘出现 prototypes/<id> 目录')
  ok(fs.existsSync(path.join(protoDir, 'meta.json')), '写入 meta.json')
  const promptMD = writeText(path.join(protoDir, 'prompt.md'))
  ok(promptMD.includes('完整单文件 HTML'), 'prompt.md 写入完整制作规则')
  ok(promptMD.includes('MCP 制作规则'), 'prompt.md 带 MCP 复刻规则')
  ok(promptMD.includes('DESIGN.md'), 'prompt.md 保留风格规范')
  const protoMeta = readJSON(path.join(protoDir, 'meta.json'))
  ok(protoMeta?.styleSlug === styleSlug, '原型绑定到指定风格 slug')
  ok(protoMeta?.title === '会员中心页面', `名称按需求自动起（${protoMeta?.title}）`)
  const htmlPath = path.join(protoDir, 'index.html')
  ok(createText.includes(htmlPath), '返回 HTML 绝对路径')
  ok(createText.includes('参考页面源码'), '返回复刻参考要求')

  section('get_prototype（按标题模糊）')
  const got = await tool('get_prototype', { prototype: '会员中心' })
  ok(!isError(got), '按标题「会员中心」模糊匹配到原型')
  let gotData = null
  try { gotData = JSON.parse(textOf(got)) } catch {}
  ok(gotData?.id === protoId, '返回 id')
  ok(gotData?.platform === 'web' && gotData?.styleSlug === styleSlug, '返回平台与风格')
  ok(gotData?.htmlPath === htmlPath, '返回 HTML 路径')
  ok(Array.isArray(gotData?.pages) && gotData.pages.length === 1 && gotData.pages[0].file === 'index.html', '返回页列表')
  ok(typeof gotData?.requirement === 'string' && gotData.requirement.includes('会员中心'), '返回原始需求')
  ok(gotData?.done === false && typeof gotData?.pendingPrompt === 'string' && gotData.pendingPrompt.length > 0,
    '未完成时附上待写提示词')

  section('add_page')
  const added = await tool('add_page', {
    prototype: '会员中心',
    title: '积分明细',
    requirement: '列出积分获取和消耗记录，支持按时间筛选'
  })
  ok(!isError(added), '新增页面成功')
  const addText = textOf(added)
  ok(addText.includes('积分明细'), '返回新页面名称')
  const pagePath = addText.match(/保存到[：:]\s*`([^`]+)`/)?.[1]
  ok(!!pagePath && pagePath.endsWith('page-02.html'), `返回新页面绝对路径（${pagePath ?? '无'}）`)
  ok(addText.includes('沿用现有页面的样式'), '返回沿用样式的规则')
  const pages = readJSON(path.join(protoDir, 'pages.json'))
  ok(Array.isArray(pages) && pages.length === 2 && pages[1]?.title === '积分明细', 'pages.json 追加新页面')

  section('revise_prototype')
  const revised = await tool('revise_prototype', {
    prototype: '会员中心',
    instruction: '把兑换入口改成按钮，放在积分下方'
  })
  ok(!isError(revised), '一句话修改已有原型成功')
  const reviseText = textOf(revised)
  ok(reviseText.includes(htmlPath) && reviseText.includes('原地修改'), '返回原地修改路径与规则')
  ok(writeText(path.join(protoDir, 'prompt.md')).includes('修改记录'), 'prompt.md 追加修改记录')

  section('create_doc')
  const docReply = await tool('create_doc', {
    prototype: '会员中心',
    template: 'prd-standard',
    scope: '只写背景和目标'
  })
  ok(!isError(docReply), '按模板写文档成功')
  const docText = textOf(docReply)
  ok(docText.includes('已在 SpaceDesign 新建需求文档'), '返回「已新建」说明')
  ok(docText.includes('完整的写作要求'), '返回写作规则')
  const docId = docText.match(/ID[：:]\s*`?([^`\s]+)`?/)?.[1]
  const docDir = path.join(dataRoot, 'docs', docId ?? '-')
  ok(!!docId && fs.existsSync(docDir), '磁盘出现 docs/<id> 目录')
  const docMeta = readJSON(path.join(docDir, 'meta.json'))
  ok(docMeta?.templateSlug === 'prd-standard' && docMeta?.protoID === protoId && docMeta?.scope === '只写背景和目标',
    '文档 meta 记录模板、关联原型与范围')
  const docPromptMD = writeText(path.join(docDir, 'prompt.md'))
  ok(docPromptMD.includes('写作范围') && docPromptMD.includes('待确认问题'), 'prompt.md 写入完整写作要求')
  ok(docText.includes(path.join(docDir, 'doc.md')), '返回 doc.md 绝对路径')

  section('读文档与列表')
  const gotDoc = await tool('get_doc', { doc: '只写背景' })
  ok(!isError(gotDoc), '按文档名模糊匹配')
  let gotDocData = null
  try { gotDocData = JSON.parse(textOf(gotDoc)) } catch {}
  ok(gotDocData?.id === docId && gotDocData?.prototypeId === protoId, '返回文档 id 与关联原型')
  const listedDocs = JSON.parse(textOf(await tool('list_docs', {})))
  ok(listedDocs?.count === 1 && listedDocs.docs?.[0]?.id === docId, 'list_docs 列出文档')
  ok(Array.isArray(listedDocs?.templates) && listedDocs.templates.length >= 4, 'list_docs 一并返回模板')
  const listedProtos = JSON.parse(textOf(await tool('list_prototypes', { query: '会员' })))
  ok(listedProtos?.count === 1 && listedProtos.prototypes?.[0]?.id === protoId, 'list_prototypes 可按关键词过滤')

  section('其余读工具')
  const listedStyles = JSON.parse(textOf(await tool('list_styles', { query: 'Linear' })))
  ok(listedStyles?.count >= 1 && listedStyles.styles?.some((style) => style.slug === styleSlug), 'list_styles 按关键词过滤')
  const element = await tool('get_element', { element: 'motion-island-expand' })
  ok(!isError(element) && textOf(element).includes('设计元素'), 'get_element 返回元素规范')
  const listedElements = JSON.parse(textOf(await tool('list_elements', { kind: 'motion' })))
  ok(listedElements?.count > 0 && listedElements.elements?.every((entry) => entry.kind === 'motion'), 'list_elements 按分类过滤')
  const inspiration = await tool('get_inspiration', { site: 'Linear' })
  ok(!isError(inspiration) && textOf(inspiration).includes('借鉴'), 'get_inspiration 返回参考要点')

  section('prompts')
  const prompts = await request('prompts/list')
  const promptNames = (prompts.result?.prompts ?? []).map((prompt) => prompt.name)
  ok(['draw_prototype', 'revise_prototype', 'write_doc'].every((name) => promptNames.includes(name)),
    `三条斜杠命令齐全（有 ${promptNames.join(',')}）`)
  const draw = await request('prompts/get', { name: 'draw_prototype', arguments: { style: 'Linear', requirement: '会员中心' } })
  ok(draw.result?.messages?.[0]?.content?.text?.includes('create_prototype'), 'prompts/get 返回可执行指令')

  section('免费额度')
  const second = await tool('create_prototype', { requirement: '再做一个登录页', style: styleSlug })
  ok(isError(second), '第二次新建原型返回 isError')
  const upgrade = textOf(second)
  ok(upgrade.includes('体验次数已用完'), '返回升级提示')
  ok(upgrade.includes('¥') && upgrade.includes('https://design.konge.space/#pricing'), '提示带价格与购买网址')
  const entitlement = readJSON(path.join(dataRoot, '.entitlement.json'))
  ok(entitlement?.used?.prototype === 1, '免费次数按 1 次记录')
  const secondDoc = await tool('create_doc', { prototype: '会员中心', template: 'one-pager' })
  ok(isError(secondDoc) && textOf(secondDoc).includes('新建需求文档') && textOf(secondDoc).includes('¥'),
    '新建文档的免费额度也用完并给升级提示')

  section('模糊匹配')
  const fuzzy = await tool('get_style', { style: 'Linear' })
  ok(!isError(fuzzy), '风格按名字部分匹配')
  let fuzzyData = null
  try { fuzzyData = JSON.parse(textOf(fuzzy)) } catch {}
  ok(fuzzyData?.meta?.slug === styleSlug, '匹配到 linear-site-web')
  const missing = await tool('get_style', { style: '完全不存在的风格xyz' })
  ok(isError(missing) && textOf(missing).includes('没有找到'), '找不到时返回明确提示')
  const multi = await tool('get_style', { style: 'app' })
  ok(isError(multi) && textOf(multi).includes('匹配到多个风格'), '多个候选时让用户选，不自己猜')
  ok(textOf(multi).includes('slug:'), '多候选列表带 slug')

  section('会话与调用记录')
  const history = readJSON(path.join(dataRoot, '.mcp', 'history.json'))
  ok(Array.isArray(history) && history.length === 200, `history.json 只保留最近 200 条（${history?.length ?? 0} 条）`)
  ok(Array.isArray(history) && history.some((entry) => entry.tool !== 'old'), '新调用追加在旧记录之后')
  ok(Array.isArray(history) && history.every((entry) => typeof entry.tool === 'string' &&
    typeof entry.at === 'string' && typeof entry.ok === 'boolean'), 'history 字段为 tool/at/ok')
  ok(Array.isArray(history) && history.filter((entry) => entry.tool === 'create_prototype').length === 2 &&
    history.filter((entry) => entry.tool === 'create_prototype' && entry.ok === false).length === 1,
    '失败的调用也记进 history')
  const sessionNow = readJSON(sessionFile)
  ok(sessionNow?.calls >= 8 && typeof sessionNow?.lastTool === 'string', '会话文件累计调用次数与最后工具')
  ok(unexpectedLines.length === 0, `stdout 只有协议 JSON${unexpectedLines.length ? `（混入：${unexpectedLines[0]}）` : ''}`)
} catch (error) {
  failures.push(`测试异常：${error instanceof Error ? error.message : String(error)}`)
  console.error(error)
} finally {
  child.stdin.end()
  exitCode = await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try { child.kill() } catch {}
      resolve('timeout')
    }, 15000)
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve(code)
    })
  })
  const sessionDir = path.join(dataRoot, '.mcp', 'sessions')
  const leftSessions = fs.existsSync(sessionDir) ? fs.readdirSync(sessionDir).filter((name) => name.endsWith('.json')) : []
  ok(leftSessions.length === 0, '退出后删除会话文件')
  ok(exitCode === 0, `MCP 进程正常退出（code=${exitCode}）`)
  if (stderrText.trim()) console.log(`\n[stderr]\n${stderrText.trim().slice(0, 3000)}`)
  console.log(`\n通过 ${passed} 项，失败 ${failures.length} 项`)
  if (keep) {
    console.log(`数据目录：${dataRoot}`)
  } else {
    try { fs.rmSync(dataRoot, { recursive: true, force: true }) } catch {}
  }
  if (failures.length > 0) {
    console.error(`失败：\n- ${failures.join('\n- ')}`)
    process.exit(1)
  }
  console.log('MCP TEST OK')
}
