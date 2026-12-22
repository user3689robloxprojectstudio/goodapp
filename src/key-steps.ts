export type KeyStep = { title: string; url: string; seconds: number }

export function normalizeKeySteps(value: unknown): KeyStep[] | null {
  if (!Array.isArray(value) || value.length > 5) return null
  const steps: KeyStep[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') return null
    const title = entry.title
    const url = entry.url
    const seconds = entry.seconds
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 100 ||
      typeof url !== 'string' || url.trim().length > 2048 || !Number.isInteger(seconds) || seconds < 5 || seconds > 60) return null
    try {
      const parsed = new URL(url.trim())
      if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) return null
    } catch {
      return null
    }
    steps.push({ title: title.trim(), url: url.trim(), seconds })
  }
  return steps
}

export function keyStepSecondsRemaining(readyAt: string | null, now = Date.now()) {
  if (!readyAt) return 0
  const ready = Date.parse(readyAt)
  return Number.isFinite(ready) ? Math.max(0, Math.ceil((ready - now) / 1000)) : 0
}
