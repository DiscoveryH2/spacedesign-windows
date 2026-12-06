import path from 'node:path'
import { app } from 'electron'
import { Store } from './store'
import { skills, tools } from '../shared/catalogs'

interface RpcRequest {
  jsonrpc: '2.0'
  id?: string | number | null
  method: string
  params?: any
}

// 极简 MCP stdio 服务：只读，让 Claude Code / Codex 直接读本地设计数据
export function startMcpServer(store: Store): void {
  const write = (message: unknown) => process.stdout.write(JSON.stringify(message) + '\n')
  const reply = (id: RpcRequest['id'], result: unknown) => write({ jsonrpc: '2.0', id, result })
  const fail = (id: RpcRequest['id'], code: number, message: string) =>
    write({ jsonrpc: '2.0', id, error: { code, message } })

  const toolsList = [
    {
      name: 'list_styles',
      description: '列出本地风格卡。返回 slug、名称、平台、标签和 DESIGN.md 的绝对路径。',
      inputSchema: {
        type: 'object',
        properties: { platform: { type: 'string', enum: ['web', 'app', 'miniapp'] } },
        additionalProperties: false
      }
    },
    {
      name: 'get_style',
      description: '读取一张风格卡的完整 DESIGN.md 与元信息。',
      inputSchema: {
        type: 'object',
        properties: { slug: { type: 'string' } },
        required: ['slug'],
        additionalProperties: false
      }
    },
    {
      name: 'list_prototypes',
      description: '列出本地设计原型，包含是否有页面、绑定的风格和目录路径。',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false }
    },
    {
      name: 'get_prototype',
      description: '读取一个设计原型的 Agent 提示词、页面列表与文件路径。',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
        additionalProperties: false
      }
    },
    {
      name: 'list_docs',
      description: '列出需求文档及模板信息。',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false }
    },
    {
      name: 'get_doc',
      description: '读取一份需求文档的 markdown 正文与提示词。',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
        additionalProperties: false
      }
    },
    {
      name: 'list_templates',
      description: '列出内置需求文档模板。',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false }
    },
    {
      name: 'list_design_skills',
      description: '列出设计 Skill 目录，可按关键词过滤。',
      inputSchema: {
        type: 'object',
        properties: { query: { type: 'string' } },
        additionalProperties: false
      }
    },
    {
      name: 'list_design_tools',
      description: '列出设计工具目录，可按关键词或分类过滤。',
      inputSchema: {
        type: 'object',
        properties: { query: { type: 'string' }, category: { type: 'string' } },
        additionalProperties: false
      }
    },
    {
      name: 'list_elements',
      description: '列出内置设计元素（组件、动效、图标、配色、字体），可按类型或关键词过滤。',
      inputSchema: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['comp', 'motion', 'icon', 'palette', 'font'] },
          query: { type: 'string' }
        },
        additionalProperties: false
      }
    },
    {
      name: 'get_element',
      description: '读取一个设计元素的完整 ELEMENT.md 规范与源码。',
      inputSchema: {
        type: 'object',
        properties: { slug: { type: 'string' } },
        required: ['slug'],
        additionalProperties: false
      }
    }
  ]

  function callTool(name: string, args: any): unknown {
    const styleDir = (slug: string) => path.join(store.root, 'styles', slug)
    const protoDir = (id: string) => path.join(store.root, 'prototypes', id)
    const docDir = (id: string) => path.join(store.root, 'docs', id)

    switch (name) {
      case 'list_styles': {
        const platform = args?.platform
        return store.styles()
          .filter((s) => !platform || s.meta.platform === platform)
          .map((s) => ({
            slug: s.meta.slug,
            name: s.meta.name,
            platform: s.meta.platform,
            tags: s.meta.tags,
            path: path.join(styleDir(s.meta.slug), 'DESIGN.md')
          }))
      }
      case 'get_style': {
        const style = store.styles().find((s) => s.meta.slug === args?.slug)
        if (!style) throw new Error(`没有这张风格卡：${args?.slug}`)
        return {
          meta: style.meta,
          designMD: style.designMD,
          dir: styleDir(style.meta.slug),
          preview: style.previewUrl ? path.join(styleDir(style.meta.slug), 'preview.html') : null
        }
      }
      case 'list_prototypes':
        return store.prototypes().map((p) => ({
          id: p.meta.id,
          title: p.meta.title,
          platform: p.meta.platform,
          styleSlug: p.meta.styleSlug,
          hasHTML: p.hasHTML,
          dir: protoDir(p.meta.id)
        }))
      case 'get_prototype': {
        const proto = store.prototypes().find((p) => p.meta.id === args?.id)
        if (!proto) throw new Error(`没有这个设计：${args?.id}`)
        return {
          id: proto.meta.id,
          title: proto.meta.title,
          platform: proto.meta.platform,
          prompt: proto.promptText,
          pages: proto.pages,
          dir: protoDir(proto.meta.id),
          index: proto.hasHTML ? path.join(protoDir(proto.meta.id), 'index.html') : null
        }
      }
      case 'list_docs':
        return store.docs().map((d) => ({
          id: d.meta.id,
          title: d.meta.title,
          template: d.meta.template,
          hasContent: d.docText.trim().length > 0,
          dir: docDir(d.meta.id)
        }))
      case 'get_doc': {
        const doc = store.docs().find((d) => d.meta.id === args?.id)
        if (!doc) throw new Error(`没有这份文档：${args?.id}`)
        return {
          id: doc.meta.id,
          title: doc.meta.title,
          markdown: doc.docText,
          prompt: doc.promptText,
          dir: docDir(doc.meta.id)
        }
      }
      case 'list_templates':
        return store.templates().map((t) => ({ slug: t.slug, name: t.name, description: t.description }))
      case 'list_design_skills': {
        const q = String(args?.query ?? '').toLowerCase()
        return skills.filter((s) => !q || `${s.name} ${s.author} ${s.summary}`.toLowerCase().includes(q))
      }
      case 'list_design_tools': {
        const q = String(args?.query ?? '').toLowerCase()
        const category = args?.category
        return tools.filter((t) => (!category || t.category === category) &&
          (!q || `${t.name} ${t.summary} ${t.url}`.toLowerCase().includes(q)))
      }
      case 'list_elements': {
        const q = String(args?.query ?? '').toLowerCase()
        const kind = args?.kind
        return store.elements()
          .filter((e) => (!kind || e.kind === kind) && (!q || `${e.name} ${e.summary} ${e.slug}`.toLowerCase().includes(q)))
          .map((e) => ({ slug: e.slug, kind: e.kind, kindTitle: e.kindTitle, name: e.name, summary: e.summary }))
      }
      case 'get_element': {
        const el = store.elements().find((e) => e.slug === args?.slug)
        if (!el) throw new Error(`没有这个设计元素：${args?.slug}`)
        return {
          slug: el.slug,
          kind: el.kind,
          name: el.name,
          elementMD: el.elementMD,
          dir: path.join(store.root, 'library', 'elements', el.slug)
        }
      }
      default:
        throw new Error(`未知工具：${name}`)
    }
  }

  function handle(request: RpcRequest): void {
    const isNotification = request.id === undefined
    if (request.method === 'initialize') {
      const clientVer = typeof request.params?.protocolVersion === 'string'
        ? request.params.protocolVersion
        : '2025-06-18'
      reply(request.id, {
        protocolVersion: clientVer,
        capabilities: { tools: {} },
        serverInfo: { name: 'spacedesign', version: app.getVersion() }
      })
      return
    }
    if (request.method === 'notifications/initialized' || isNotification) return
    if (request.method === 'ping') { reply(request.id, {}); return }
    if (request.method === 'tools/list') { reply(request.id, { tools: toolsList }); return }
    if (request.method === 'tools/call') {
      const name = request.params?.name
      try {
        const data = callTool(name, request.params?.arguments ?? {})
        reply(request.id, {
          content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }]
        })
      } catch (error) {
        reply(request.id, {
          content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }],
          isError: true
        })
      }
      return
    }
    fail(request.id ?? null, -32601, `不支持的方法：${request.method}`)
  }

  function processLine(line: string): void {
    if (!line.trim()) return
    try {
      handle(JSON.parse(line))
    } catch (error) {
      process.stderr.write(`bad request: ${String(error)}\n`)
    }
  }

  let buffer = ''
  process.stdin.setEncoding('utf8')
  process.stdin.on('data', (chunk: string) => {
    buffer += chunk
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) processLine(line)
  })
  process.stdin.on('end', () => {
    if (buffer.trim()) processLine(buffer)
    app.quit()
  })
}
