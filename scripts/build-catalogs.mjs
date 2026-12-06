// 从 macOS 版的 Swift 源里抽取设计 Skill 与工具目录，生成 Windows 版共用的 TS 数据
// 这个仓库已经提交了生成好的 src/shared/catalogs.ts，日常构建不需要跑；只有 mac 版目录有更新时才跑一次
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const project = path.resolve(here, '..')
const swiftRepo = process.env.SPACEDESIGN_SWIFT_DIR || path.join(os.homedir(), 'Documents', 'GitHub', 'space-proto')
const skillsPath = path.join(swiftRepo, 'Sources/SpaceProto/Services/DesignSkills.swift')
const toolsPath = path.join(swiftRepo, 'Sources/SpaceProto/Services/DesignTools.swift')

if (!fs.existsSync(skillsPath) || !fs.existsSync(toolsPath)) {
  console.log('跳过：找不到 mac 版 Swift 源，沿用已提交的 catalogs.ts')
  console.log('需要同步时把 SPACEDESIGN_SWIFT_DIR 指向 space-proto 目录')
  process.exit(0)
}

const skillsSrc = fs.readFileSync(skillsPath, 'utf8')
const toolsSrc = fs.readFileSync(toolsPath, 'utf8')

const skillRe = /DesignSkill\(id: "([^"]+)", name: "([^"]+)", category: \.([a-zA-Z]+), author: "([^"]+)", repo: "([^"]+)", summary: "([^"]*)", url: url\("([^"]+)"\), seedStars: (\d+)\)/g
const skills = []
for (const m of skillsSrc.matchAll(skillRe)) {
  skills.push({ id: m[1], name: m[2], category: m[3], author: m[4], repo: m[5], summary: m[6], url: m[7], seedStars: Number(m[8]) })
}

const toolRe = /tool\("([^"]+)", "([^"]+)", \.([a-zA-Z0-9]+), "([^"]*)", "([^"]+)"\)/g
const tools = []
for (const m of toolsSrc.matchAll(toolRe)) {
  tools.push({ id: m[1], name: m[2], category: m[3], summary: m[4], url: m[5] })
}

const skillCategories = {
  visual: { title: '审美与风格', note: '先定调性，再把排版、色彩与布局落到实处', symbol: 'brush' },
  motion: { title: '动效与特效', note: '该不该动、怎么动，以及怎么做出记得住的效果', symbol: 'play' },
  quality: { title: '审查与无障碍', note: '按清单审查，键盘与读屏也能用', symbol: 'check' }
}

const toolCategories = {
  design: { title: '设计素材', note: '画布、图标、字体、配色与细节打磨', symbol: 'window' },
  components: { title: '组件库', note: '复制进项目就能改的界面与动效模块', symbol: 'stack' },
  motion3d: { title: '动效 3D', note: '交互动效、着色器视觉编程与 3D 创作', symbol: 'cube' },
  aiDev: { title: 'AI 编程', note: 'AI 界面生成、代码编辑器与编程智能体', symbol: 'spark' },
  mediaWork: { title: '录屏效率', note: '产品演示录屏剪辑、音效与日常协作', symbol: 'record' }
}

const out = `// 由 scripts/build-catalogs.mjs 从 mac 版 Swift 源生成，别手改

export type SkillCategory = keyof typeof skillCategories;
export type ToolCategory = keyof typeof toolCategories;

export interface SkillItem { id: string; name: string; category: SkillCategory; author: string; repo: string; summary: string; url: string; seedStars: number }
export interface ToolItem { id: string; name: string; category: ToolCategory; summary: string; url: string }

export const skillCategories = ${JSON.stringify(skillCategories, null, 2)} as const;
export const toolCategories = ${JSON.stringify(toolCategories, null, 2)} as const;

export const skills: SkillItem[] = ${JSON.stringify(skills, null, 2)};

export const tools: ToolItem[] = ${JSON.stringify(tools, null, 2)};

export function skillOwner(skill: SkillItem): string {
  return skill.repo.split('/')[0] || skill.author;
}

export function hostOf(url: string): string {
  try { return new URL(url).host.replace(/^www\\./, '') } catch { return url }
}
`

fs.mkdirSync(path.join(project, 'src/shared'), { recursive: true })
fs.writeFileSync(path.join(project, 'src/shared/catalogs.ts'), out)
console.log(`catalogs: ${skills.length} skills, ${tools.length} tools`)
