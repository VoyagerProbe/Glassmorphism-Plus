import type { NodeCardPingPairSnapshot, NodeCardPingSample } from '@/types/node-card-ping'

// The current status follows the latest real observation, never a historical cursor.
export function describePingTask(snapshot?: NodeCardPingPairSnapshot) {
  const latest = snapshot?.samples.reduce<NodeCardPingSample | undefined>((last, sample) => (
    sample.observed && (!last || sample.timestamp > last.timestamp) ? sample : last
  ), undefined)
  const status = snapshot?.status ?? 'pending'
  const currentUnreachable = Boolean(latest && latest.latency === null && latest.loss === 1)
  const statusText = snapshot?.error
    ? '更新失败'
    : {
        pending: '等待采样',
        data: '',
        confirmed_missing: '无采样',
        error: '更新失败',
        stale: '数据稍旧',
      }[status]
  const statusClass = currentUnreachable
    ? 'node-card-ping-status-dot-outage'
    : snapshot?.error
      ? 'bg-destructive'
      : {
          pending: 'bg-muted-foreground/45',
          data: 'bg-emerald-500',
          confirmed_missing: 'bg-amber-500',
          error: 'bg-destructive',
          stale: 'bg-sky-500',
        }[status]
  return {
    status,
    statusText,
    statusClass,
    currentUnreachable,
    accessibleStatusText: currentUnreachable ? '探测不可达' : statusText || '数据正常',
    latency: latest?.latency ?? null,
    loss: latest?.loss === null || latest?.loss === undefined ? null : latest.loss * 100,
  }
}

export type PingTaskDescription = ReturnType<typeof describePingTask>

export function formatPingLoss(percent: number | null): string {
  if (percent === null || !Number.isFinite(percent) || percent < 0 || percent > 100)
    return '—'
  if (percent === 100)
    return '100%'
  if (percent > 0 && percent < 0.1)
    return '<0.1%'
  if (percent > 99.9)
    return '>99.9%'
  if (percent < 10 && percent > 9.9)
    return '<10%'
  return `${percent.toFixed(1)}%`
}

export function formatClassicLoss(percent: number | null): string {
  return percent === null ? '-' : `${percent >= 100 ? '100' : percent.toFixed(1)}%`
}
