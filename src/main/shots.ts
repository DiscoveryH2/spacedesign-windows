import { BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'

interface ShotJob {
  slug: string
  /** 缓存目录名：slug@页面修改时间指纹，页面真的变了才重截 */
  name: string
  file: string
  width: number
  height: number
  /** 风格卡截三屏做轮播；原型卡只要一屏 */
  multi: boolean
  resolve: (url: string | null) => void
}

// 风格卡封面：用隐藏窗口真实渲染展示页（原网页快照或示例页）再截图，缓存到 .cache/style-shots
// 每张风格卡从页首、页面三分之一、三分之二处各截一屏，卡片里可以轮播；截图目录带页面修改时间的指纹。
export class StyleShots {
  private dir: string
  private queue: ShotJob[] = []
  private inFlight = new Map<string, Promise<string | null>>()
  private windows = new Set<BrowserWindow>()
  private active = 0
  private closed = false
  private static readonly CONCURRENCY = 2
  private static readonly LOAD_TIMEOUT_MS = 10000
  /** 一屏占位，等图片、字体和入场动画落定 */
  private static readonly SETTLE_MS = 460
  /** 翻到下一页后等它渲染出来 */
  private static readonly SCROLL_SETTLE_MS = 320
  private static readonly SCREENS = 3
  private static readonly MOBILE_WIDTH = 390
  private static readonly MOBILE_HEIGHT = 844
  private static readonly WEB_WIDTH = 1440
  private static readonly WEB_HEIGHT = 900

  constructor(root: string) {
    this.dir = path.join(root, '.cache', 'style-shots')
  }

  /**
   * 要一张卡的封面。风格卡返回 shot-0.png 并在链接末尾带上 #n=3，
   * 渲染层按 n 推出 shot-1、shot-2；缓存里只有一屏时 n 就是 1，卡片退回单图。
   */
  shot(slug: string, previewFile: string, platform: string, stamp = ''): Promise<string | null> {
    if (this.closed) return Promise.resolve(null)
    if (!previewFile || !fs.existsSync(previewFile)) return Promise.resolve(null)
    const fingerprint = stamp || StyleShots.mtimeStamp(previewFile)
    if (!fingerprint) return Promise.resolve(null)
    // 原型卡复用同一套截图管线，但卡片上只显示一屏；看文件在不在 prototypes/ 下最稳
    const multi = !previewFile.split(/[\\/]/).includes('prototypes')
    const name = `${slug}@${fingerprint}`

    const cached = this.cachedShots(name, multi)
    if (cached) return Promise.resolve(cached)

    const existing = this.inFlight.get(name)
    if (existing) return existing

    const web = platform === 'web'
    const promise = new Promise<string | null>((resolve) => {
      this.queue.push({
        slug,
        name,
        file: previewFile,
        width: web ? StyleShots.WEB_WIDTH : StyleShots.MOBILE_WIDTH,
        height: web ? StyleShots.WEB_HEIGHT : StyleShots.MOBILE_HEIGHT,
        multi,
        resolve
      })
      void this.pump()
    }).finally(() => {
      this.inFlight.delete(name)
    })

    this.inFlight.set(name, promise)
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

  /** 缓存目录名里带页面修改时间，内容不变就不重截 */
  private static mtimeStamp(file: string): string {
    try {
      return Math.round(fs.statSync(file).mtimeMs).toString(36)
    } catch {
      return ''
    }
  }

  private folderOf(name: string): string {
    return path.join(this.dir, name)
  }

  private url(name: string, count: number): string {
    const base = 'sd://data/.cache/style-shots/' + encodeURIComponent(name) + '/shot-0.png'
    return count > 1 ? `${base}#n=${count}` : base
  }

  /** 缓存里连着的几屏：shot-0 存在才算命中，缺哪屏就从哪屏往后不再算 */
  private cachedShots(name: string, multi: boolean): string | null {
    const folder = this.folderOf(name)
    if (!fs.existsSync(path.join(folder, 'shot-0.png'))) return null
    let count = 1
    while (multi && count < StyleShots.SCREENS && fs.existsSync(path.join(folder, `shot-${count}.png`))) count++
    return this.url(name, count)
  }

  /** 这版截图还没截好时先用上一次的图，别让卡片闪成空白 */
  private staleShots(slug: string, multi: boolean): string | null {
    let names: string[]
    try {
      names = fs.readdirSync(this.dir).filter((name) => name.startsWith(`${slug}@`))
    } catch {
      return null
    }
    names.sort().reverse()
    for (const name of names) {
      const url = this.cachedShots(name, multi)
      if (url) return url
    }
    return null
  }

  private async pump(): Promise<void> {
    while (!this.closed && this.active < StyleShots.CONCURRENCY && this.queue.length > 0) {
      const job = this.queue.shift()!
      this.active++
      void this.capture(job)
        .catch(() => job.resolve(this.staleShots(job.slug, job.multi)))
        .finally(() => {
          this.active--
          void this.pump()
        })
    }
  }

  private static sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }

  private async capture(job: ShotJob): Promise<void> {
    if (this.closed) {
      job.resolve(null)
      return
    }
    const win = new BrowserWindow({
      show: false,
      // 视口按 CSS 像素算，窗口边框不能吃掉内容区
      useContentSize: true,
      width: job.width,
      height: job.height,
      webPreferences: {
        offscreen: true,
        sandbox: true,
        contextIsolation: true,
        // 隐藏窗口默认会被降频，滚动截图和入场动画会卡在半截
        backgroundThrottling: false
      }
    })
    // 屏幕比视口小时系统会把窗口压到工作区高度，这里再设一次，保证截出来就是完整视口
    if (!win.isDestroyed()) win.setContentSize(job.width, job.height)
    this.windows.add(win)
    let settled = false
    const finish = (url: string | null) => {
      if (settled) return
      settled = true
      job.resolve(url)
    }
    try {
      // 原网页快照会去线上拉图片和字体，等不到全部加载完也照样截当前画面
      await Promise.race([
        win.loadFile(job.file).catch(() => {}),
        StyleShots.sleep(StyleShots.LOAD_TIMEOUT_MS)
      ])
      if (this.closed || win.isDestroyed()) {
        finish(null)
        return
      }
      await StyleShots.sleep(StyleShots.SETTLE_MS)
      if (this.closed || win.isDestroyed()) {
        finish(null)
        return
      }

      const shots: Buffer[] = []
      if (job.multi) {
        await this.preparePage(win, true)
        const metrics = await this.evalJSON(win, '({ max: __sdMax(), view: __sdView() })')
        const max = Number(metrics?.max) || 0
        const view = Number(metrics?.view) || job.height
        const positions = [0]
        // 页面基本上不能滚（内容只有一屏）就只留首屏，卡片自动退回单图
        if (max > Math.max(60, view * 0.15)) {
          positions.push(Math.round(max / 3), Math.round((max * 2) / 3))
        }
        for (const y of positions) {
          await this.runJS(win, `__sdTo(${Math.max(0, Math.round(y))})`)
          await StyleShots.sleep(y === 0 ? 120 : StyleShots.SCROLL_SETTLE_MS)
          if (this.closed || win.isDestroyed()) {
            finish(null)
            return
          }
          const png = await this.snapshot(win, job.width)
          if (!png) {
            // 首屏就是空白说明整页没画出来，别拿后面两屏凑数
            if (shots.length === 0) {
              finish(null)
              return
            }
            continue
          }
          shots.push(png)
        }
      } else {
        await this.preparePage(win, false)
        const png = await this.snapshot(win, job.width)
        if (png) shots.push(png)
      }

      if (shots.length === 0) {
        finish(this.staleShots(job.slug, job.multi))
        return
      }
      this.save(job, shots)
      finish(this.url(job.name, shots.length))
    } finally {
      this.windows.delete(win)
      if (!win.isDestroyed()) win.destroy()
    }
  }

  /**
   * 停掉滚动动画和系统滚动条，并找出页面里真正在滚的那块（手机展示页常把内容放在内部滚动区）。
   * 然后就可以用 __sdMax/__sdView/__sdTo 在各个位置截图。
   */
  private async preparePage(win: BrowserWindow, multi: boolean): Promise<void> {
    const freeze = multi ? '*,*::before,*::after{animation-duration:.001s!important;animation-delay:0s!important;transition:none!important;scroll-behavior:auto!important}' : ''
    const script = `(function(){
      try {
        var s=document.createElement('style');
        s.textContent='${freeze}::-webkit-scrollbar{display:none}';
        document.head&&document.head.appendChild(s);
      } catch (e) {}
      var de=document.scrollingElement||document.documentElement;
      window.__sdScroller=null;
      try {
        if (de.scrollHeight-innerHeight<60) {
          var best=null, area=0;
          document.querySelectorAll('*').forEach(function(el){
            var cs=getComputedStyle(el);
            if(!/(auto|scroll)/.test(cs.overflowY)) return;
            if(el.scrollHeight-el.clientHeight<60) return;
            var r=el.getBoundingClientRect(); var a=r.width*r.height;
            if(a>area){ area=a; best=el; }
          });
          window.__sdScroller=best;
        }
        window.__sdMax=function(){ var el=window.__sdScroller; return el?el.scrollHeight-el.clientHeight:Math.max(0,de.scrollHeight-innerHeight); };
        window.__sdView=function(){ var el=window.__sdScroller; return el?el.clientHeight:innerHeight; };
        window.__sdTo=function(y){ var el=window.__sdScroller; if(el){ el.scrollTop=y } else { window.scrollTo(0,y) } };
      } catch (e) {}
      return 1;
    })()`
    try {
      await win.webContents.executeJavaScript(script, true)
    } catch {}
  }

  private async runJS(win: BrowserWindow, code: string): Promise<void> {
    try {
      await win.webContents.executeJavaScript(code, true)
    } catch {}
  }

  private async evalJSON(win: BrowserWindow, code: string): Promise<Record<string, number> | null> {
    try {
      const raw = await win.webContents.executeJavaScript(`JSON.stringify(${code})`, true)
      if (typeof raw !== 'string') return null
      const parsed: unknown = JSON.parse(raw)
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : null
    } catch {
      return null
    }
  }

  /** 截当前视口。空白（整屏一个颜色）当作失败，换下一屏或退回截图 */
  private async snapshot(win: BrowserWindow, viewportWidth: number): Promise<Buffer | null> {
    for (let attempt = 0; attempt < 2; attempt++) {
      let image: Electron.NativeImage
      try {
        image = await win.webContents.capturePage()
      } catch {
        return null
      }
      if (!image.isEmpty() && !StyleShots.isBlank(image)) {
        const maxWidth = viewportWidth > 600 ? 1024 : 480
        const resized = image.getSize().width > maxWidth
          ? image.resize({ width: maxWidth, quality: 'good' })
          : image
        return resized.toPNG()
      }
      await StyleShots.sleep(160)
    }
    return null
  }

  /** 整屏同一个颜色（还没画出来）就当作空白 */
  private static isBlank(image: Electron.NativeImage): boolean {
    const { width, height } = image.getSize()
    if (width < 8 || height < 8) return true
    let bitmap: Buffer
    try {
      bitmap = image.toBitmap()
    } catch {
      return false
    }
    if (bitmap.length < width * height * 4) return false
    const sample = (x: number, y: number): [number, number, number] => {
      const i = (y * width + x) * 4
      return [bitmap[i], bitmap[i + 1], bitmap[i + 2]]
    }
    const base = sample(Math.floor(width / 2), Math.floor(height / 2))
    for (let i = 1; i < 12; i++) {
      for (let j = 1; j < 12; j++) {
        const [r, g, b] = sample(Math.floor((width * i) / 12), Math.floor((height * j) / 12))
        if (Math.abs(r - base[0]) + Math.abs(g - base[1]) + Math.abs(b - base[2]) > 6) return false
      }
    }
    return true
  }

  /** 先写临时目录再整体改名，避免只写了一半的缓存被当成有效截图 */
  private save(job: ShotJob, shots: Buffer[]): void {
    const folder = this.folderOf(job.name)
    const tmp = `${folder}.${process.pid}.${Date.now()}.tmp`
    try {
      fs.mkdirSync(tmp, { recursive: true })
      shots.forEach((png, i) => fs.writeFileSync(path.join(tmp, `shot-${i}.png`), png))
      fs.rmSync(folder, { recursive: true, force: true })
      fs.renameSync(tmp, folder)
    } catch {
      try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
      return
    }
    this.cleanup(job.slug, job.name)
  }

  /** 同一个 slug 只留最新一版缓存，清掉旧指纹和上一版的 .jpg */
  private cleanup(slug: string, keep: string): void {
    let names: string[]
    try {
      names = fs.readdirSync(this.dir)
    } catch {
      return
    }
    for (const name of names) {
      if (name === keep) continue
      if (name === slug || name === `${slug}.jpg` || name.startsWith(`${slug}@`)) {
        try { fs.rmSync(path.join(this.dir, name), { recursive: true, force: true }) } catch {}
      }
    }
  }
}
