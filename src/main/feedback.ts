// 意见反馈：文字最多 200 字，截图最多 3 张，提交到官网后台 /api/feedback（与 macOS 原生版 FeedbackSheet.swift 同一个接口和字段）
import { app, nativeImage } from 'electron'
import { apiRequest, getDeviceId } from './license'
import { osLabel } from './platform'

export const FEEDBACK_MAX_TEXT = 200
export const FEEDBACK_MAX_SHOTS = 3
export const FEEDBACK_EMAIL = '77213305@qq.com'

/** 截图缩到长边 1600，转 JPEG；还太大就降质量，单张不超过 550KB（后台上限 600KB） */
function toJpegBase64(dataUrl: string): string | null {
  const img = nativeImage.createFromDataURL(dataUrl)
  if (img.isEmpty()) return null
  const { width, height } = img.getSize()
  const scale = Math.min(1, 1600 / Math.max(width, height))
  const resized = scale < 1 ? img.resize({ width: Math.round(width * scale), height: Math.round(height * scale), quality: 'best' }) : img
  for (const q of [80, 65, 50, 35]) {
    const buf = resized.toJPEG(q)
    if (buf.length <= 550 * 1024) return buf.toString('base64')
  }
  return null
}

export async function submitFeedback(input: { text: string; contact: string; shots: string[]; pro: boolean; serial?: string }): Promise<void> {
  const text = String(input.text ?? '').trim().slice(0, FEEDBACK_MAX_TEXT)
  if (!text) throw new Error('先写几句反馈')
  const images = (input.shots ?? []).slice(0, FEEDBACK_MAX_SHOTS).map(toJpegBase64).filter(Boolean)
  const body: Record<string, unknown> = {
    text,
    contact: String(input.contact ?? '').trim(),
    images,
    version: app.getVersion(),
    os: osLabel(),
    device: getDeviceId(),
    pro: Boolean(input.pro)
  }
  if (input.pro && input.serial) body.serial = input.serial
  let res: any
  try {
    res = await apiRequest('api/feedback', 'POST', body)
  } catch (err) {
    throw new Error(`网络连不上（${err instanceof Error ? err.message : String(err)}），可以稍后再试，或发邮件到 ${FEEDBACK_EMAIL}`)
  }
  if (res?.ok !== true) throw new Error(res?.error || '提交失败，稍后再试')
}
