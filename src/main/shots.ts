import { BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'

interface ShotJob {
  slug: string
  file: string
  width: number
  height: number
  resolve: (url: string | null) => void
}

// 风格卡封面：用隐藏窗口真实渲染 preview.html 再截图，缓存到 .cache/style-shots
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

  shot(slug: string, previewFile: string, platform: string): Promise<string | null> {
    if (this.closed) return Promise.resolve(null)
    const cached = path.join(this.dir, `${slug}.jpg`)
    if (fs.existsSync(cached)) return Promise.resolve(this.url(slug))
    if (!fs.existsSync(previewFile)) return Promise.resolve(null)

    const existing = this.inFlight.get(slug)
    if (existing) return existing

    const promise = new Promise<string | null>((resolve) => {
      const mobile = platform !== 'web'
      this.queue.push({
        slug,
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

  private url(slug: string): string {
    return 'sd://data/.cache/style-shots/' + encodeURIComponent(slug) + '.jpg'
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
      await Promise.race([
        win.loadFile(job.file),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('shot timeout')), StyleShots.LOAD_TIMEOUT_MS)
        )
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
      const finalPath = path.join(this.dir, `${job.slug}.jpg`)
      const tmpPath = `${finalPath}.${process.pid}.${Date.now()}.tmp`
      fs.writeFileSync(tmpPath, jpeg)
      fs.renameSync(tmpPath, finalPath)
      job.resolve(this.url(job.slug))
    } finally {
      this.windows.delete(win)
      if (!win.isDestroyed()) win.destroy()
    }
  }
}
