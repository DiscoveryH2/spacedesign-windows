import { BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'

interface ShotJob {
  slug: string
  name: string
  file: string
  width: number
  height: number
  resolve: (url: string | null) => void
}

// 风格卡封面：用隐藏窗口真实渲染展示页（原网页快照或示例页）再截图，缓存到 .cache/style-shots
// 文件名带上页面的修改时间，页面变了就重截
export class StyleShots {
  private dir: string
  private queue: ShotJob[] = []
  private inFlight = new Map<string, Promise<string | null>>()
  private windows = new Set<BrowserWindow>()
  private active = 0
  private closed = false
  private static readonly CONCURRENCY = 2
  private static readonly LOAD_TIMEOUT_MS = 10000

  constructor(private root: string) {
    this.dir = path.join(root, '.cache', 'style-shots')
  }

  shot(slug: string, previewFile: string, platform: string, stamp = ''): Promise<string | null> {
    if (this.closed) return Promise.resolve(null)
    const name = stamp ? `${slug}@${stamp}` : slug
    const cached = path.join(this.dir, `${name}.jpg`)
    if (fs.existsSync(cached)) return Promise.resolve(this.url(name))
    if (!fs.existsSync(previewFile)) return Promise.resolve(null)

    const existing = this.inFlight.get(slug)
    if (existing) return existing

    const promise = new Promise<string | null>((resolve) => {
      const mobile = platform !== 'web'
      this.queue.push({
        slug,
        name,
        file: previewFile,
        width: mobile ? 430 : 1280,
        height: mobile ? 932 : 800,
        resolve
      })
      void this.pump()
    }).finally(() => {
      this.inFlight.delete(slug)
    })

    this.inFlight.set(slug, promise)
    return promise
  }

  destroyAll(): void {
    this.closed = true
    while (this.queue.length > 0) {
      this.queue.shift()?.resolve(null)
    }
    for (const win of this.windows) {
      if (!win.isDestroyed()) win.destroy()
    }
    this.windows.clear()
  }

  private url(name: string): string {
    return 'sd://data/.cache/style-shots/' + encodeURIComponent(name) + '.jpg'
  }

  private async pump(): Promise<void> {
    while (!this.closed && this.active < StyleShots.CONCURRENCY && this.queue.length > 0) {
      const job = this.queue.shift()!
      this.active++
      void this.capture(job)
        .catch(() => job.resolve(null))
        .finally(() => {
          this.active--
          void this.pump()
        })
    }
  }

  private async capture(job: ShotJob): Promise<void> {
    if (this.closed) {
      job.resolve(null)
      return
    }
    const win = new BrowserWindow({
      show: false,
      width: job.width,
      height: job.height,
      webPreferences: { offscreen: true, sandbox: true, contextIsolation: true }
    })
    this.windows.add(win)
    try {
      // 原网页快照会去线上拉图片和字体，等不到全部加载完也照样截当前画面
      await Promise.race([
        win.loadFile(job.file).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, StyleShots.LOAD_TIMEOUT_MS))
      ])
      if (this.closed || win.isDestroyed()) {
        job.resolve(null)
        return
      }
      await new Promise((resolve) => setTimeout(resolve, 420))
      if (this.closed || win.isDestroyed()) {
        job.resolve(null)
        return
      }
      const image = await win.webContents.capturePage()
      const jpeg = image.toJPEG(82)
      fs.mkdirSync(this.dir, { recursive: true })
      for (const old of fs.readdirSync(this.dir)) {
        if (old === `${job.slug}.jpg` || old.startsWith(`${job.slug}@`)) {
          try { fs.rmSync(path.join(this.dir, old)) } catch {}
        }
      }
      const finalPath = path.join(this.dir, `${job.name}.jpg`)
      const tmpPath = `${finalPath}.${process.pid}.${Date.now()}.tmp`
      fs.writeFileSync(tmpPath, jpeg)
      fs.renameSync(tmpPath, finalPath)
      job.resolve(this.url(job.name))
    } finally {
      this.windows.delete(win)
      if (!win.isDestroyed()) win.destroy()
    }
  }
}
