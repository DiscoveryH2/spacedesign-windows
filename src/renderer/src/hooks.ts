import { useCallback, useEffect, useRef, useState } from 'react'

export function useAsync<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const loadRef = useRef(load)
  loadRef.current = load

  const run = useCallback(async () => {
    setLoading(true)
    try {
      const next = await loadRef.current()
      setData(next)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void run() }, deps)

  return { data, loading, error, reload: run }
}

export function useQueryState<T extends string>(initial: T) {
  return useState<T>(initial)
}

export function formatStars(value: number): string {
  if (value >= 100000) return `${Math.round(value / 1000)}k`
  if (value >= 1000) {
    const text = (value / 1000).toFixed(1)
    return text.endsWith('.0') ? `${Math.round(value / 1000)}k` : `${text}k`
  }
  return String(value)
}

export function relativeTime(iso?: string): string {
  if (!iso) return ''
  const date = new Date(iso)
  const diff = Date.now() - date.getTime()
  if (Number.isNaN(diff)) return ''
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} 小时前`
  const days = Math.floor(hours / 24)
  return `${days} 天前`
}

export function hostOf(url: string): string {
  try { return new URL(url).host.replace(/^www\./, '') } catch { return url }
}

export function platformTitle(platform: string): string {
  return platform === 'web' ? '网页/PPT' : platform === 'miniapp' ? '小程序' : 'APP'
}
