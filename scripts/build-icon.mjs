// 用 1024 的 PNG 生成 Windows 需要的 ico（electron-builder 的 win.icon）
import fs from 'node:fs'
import pngToIco from 'png-to-ico'

const source = 'resources/icon.png'
if (!fs.existsSync(source)) {
  console.error('缺少 resources/icon.png，先用 sips 从 AppIcon.icns 转出来')
  process.exit(1)
}
const buffer = await pngToIco(source)
fs.writeFileSync('resources/icon.ico', buffer)
console.log('resources/icon.ico', buffer.length, 'bytes')
