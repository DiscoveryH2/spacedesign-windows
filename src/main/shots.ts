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
  private active = 0
  private static readonly CONCURRENCY = 2

  constructor(private root: string) {
    this.dir = path.join(root, '.cache', 'style-shots')
  }

  shot(slug: string, previewFile: string, platform: string): Promise<string | null> {
    const cached = path.join(this.dir, `${slug}.jpg`)
    if (fs.existsSync(cached)) return Promise.resolve(this.url(slug))
    if (!fs.existsSync(previewFile)) return Promise.resolve(null)
    return new Promise((resolve) => {
      const mobile = platform !== 'web'
      this.queue.push({
        slug,
        file: previewFile,
        width: mobile ? 430 : 1280,
        height: mobile ? 932 : 800,
        resolve
      })
      void this.pump()
    })
  }

  private url(slug: string): string {
    return 'sd://data/.cache/style-shots/' + encodeURIComponent(slug) + '.jpg'
  }

  private async pump(): Promise<void> {
    while (this.active < StyleShots.CONCURRENCY && this.queue.length > 0) {
      const job = this.queue.shift()!
      this.active++
      void this.capture(job)
        .catch(() => job.resolve(null))
        .finally(() => { this.active--; void this.pump() })
    }
  }

  private async capture(job: ShotJob): Promise<void> {
    const win = new BrowserWindow({
      show: false,
      width: job.width,
      height: job.height,
      webPreferences: { offscreen: true, sandbox: true, contextIsolation: true }
    })
    try {
      await win.loadFile(job.file)
      await new Promise((resolve) => setTimeout(resolve, 450))
      const image = await win.webContents.capturePage()
      const jpeg = image.toJPEG(82)
      fs.mkdirSync(this.dir, { recursive: true })
      fs.writeFileSync(path.join(this.dir, `${job.slug}.jpg`), jpeg)
      job.resolve(this.url(job.slug))
    } finally {
      if (!win.isDestroyed()) win.destroy()
    }
  }
}
