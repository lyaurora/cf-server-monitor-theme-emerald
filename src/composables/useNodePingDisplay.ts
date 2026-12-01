import type { MaybeRefOrGetter } from 'vue'
import { computed, toValue } from 'vue'
import { pingAverage, pingLatencySummary, useNodePingStats } from '@/composables/useNodePingStats'
import { useNodesStore } from '@/stores/nodes'

export type NodePingMetric = 'latency' | 'loss'

export interface NodePingBar {
  key: string
  className: string
  color?: string
  tooltip: string
}

interface OklchStop {
  at: number
  l: number
  c: number
  h: number
  a: number
}

// 基于 Tailwind v4 原生 OKLCH 色标插值：0–60ms 保持与原版 emerald-600/90 完全一致的饱和翠绿，
// 抬升黄绿/暖金过渡明度避免发闷，向高延迟平滑过渡到 green → 嫩绿 → 暖金 → amber → orange；超时单独保留 rose-500。
const LATENCY_COLOR_STOPS: readonly OklchStop[] = [
  {
    at: 60,
    l: 0.596,
    c: 0.145,
    h: 163.2,
    a: 0.9,
  },
  {
    at: 120,
    l: 0.705,
    c: 0.195,
    h: 148,
    a: 0.86,
  },
  {
    at: 180,
    l: 0.79,
    c: 0.205,
    h: 124,
    a: 0.86,
  },
  {
    at: 225,
    l: 0.805,
    c: 0.185,
    h: 88,
    a: 0.88,
  },
  {
    at: 270,
    l: 0.765,
    c: 0.19,
    h: 68,
    a: 0.88,
  },
  {
    at: 360,
    l: 0.705,
    c: 0.213,
    h: 47.6,
    a: 0.88,
  },
]

// 丢包连续色带（%）：0% 保持原版 emerald-600/90，1% 起平滑预警至亮金（4%）→ 亮橙（10%）→ 玫红（22%+）。
const LOSS_COLOR_STOPS: readonly OklchStop[] = [
  {
    at: 0,
    l: 0.596,
    c: 0.145,
    h: 163.2,
    a: 0.9,
  },
  {
    at: 1,
    l: 0.705,
    c: 0.195,
    h: 146,
    a: 0.86,
  },
  {
    at: 4,
    l: 0.8,
    c: 0.188,
    h: 86,
    a: 0.88,
  },
  {
    at: 10,
    l: 0.705,
    c: 0.213,
    h: 47.6,
    a: 0.88,
  },
  {
    at: 22,
    l: 0.645,
    c: 0.246,
    h: 16.4,
    a: 0.88,
  },
]

function formatOklch(l: number, c: number, h: number, a: number): string {
  const hue = ((h % 360) + 360) % 360
  return `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${hue.toFixed(1)} / ${a.toFixed(2)})`
}

const TIMEOUT_BAR_COLOR = formatOklch(0.645, 0.246, 16.4, 0.88)

function sampleColorRamp(value: number, stops: readonly OklchStop[]): string {
  const first = stops[0]!
  if (!Number.isFinite(value) || value <= first.at)
    return formatOklch(first.l, first.c, first.h, first.a)
  for (let i = 1; i < stops.length; i++) {
    const prev = stops[i - 1]!
    const next = stops[i]!
    if (value <= next.at) {
      const ratio = next.at === prev.at
        ? 0
        : (value - prev.at) / (next.at - prev.at)
      return formatOklch(
        prev.l + (next.l - prev.l) * ratio,
        prev.c + (next.c - prev.c) * ratio,
        prev.h + (next.h - prev.h) * ratio,
        prev.a + (next.a - prev.a) * ratio,
      )
    }
  }
  const last = stops.at(-1)!
  return formatOklch(last.l, last.c, last.h, last.a)
}

function formatBarTime(time: number): string {
  const date = new Date(time)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function getLatencyBarColor(latency: number): string {
  // 按 1ms 量化，与 Tooltip 展示精度对齐，避免亚毫秒波动引起色值字符串反复变更
  return sampleColorRamp(Math.round(latency), LATENCY_COLOR_STOPS)
}

function getLossBarColor(loss: number): string {
  // 按 0.1% 量化，与 Tooltip 展示精度对齐
  return sampleColorRamp(Math.round(loss * 10) / 10, LOSS_COLOR_STOPS)
}

const emptyBarsCache = new Map<string, NodePingBar[]>()

function getEmptyPingBars(metric: NodePingMetric, count: number): NodePingBar[] {
  const cacheKey = `${metric}:${count}`
  const cached = emptyBarsCache.get(cacheKey)
  if (cached)
    return cached
  const bars = Array.from({ length: count }, (_, index) => ({
    key: `${metric}-empty-${index}`,
    className: 'bg-muted-foreground/10',
    tooltip: 'N/A',
  }))
  emptyBarsCache.set(cacheKey, bars)
  return bars
}

export function useNodePingDisplay(
  uuid: MaybeRefOrGetter<string>,
  line: MaybeRefOrGetter<string>,
) {
  // Home-card samples are appended by the shared subscribe=all WebSocket.
  const nodesStore = useNodesStore()
  const { history, avgLoss } = useNodePingStats(uuid, line)

  /**
   * 将窗口内数据按时间划分为 pingHistoryBarCount 根柱子，
   * 每根柱按段内采样覆盖时长加权。
   */
  function buildPingBars(metric: NodePingMetric, previous?: NodePingBar[]): NodePingBar[] {
    const points = history.value
    if (!points.length)
      return []

    const barCount = nodesStore.pingHistoryBarCount
    const latestTime = points.at(-1)!.endTimeMs ?? points.at(-1)!.timeMs
    const lastTime = Math.max(nodesStore.pingNow.getTime(), latestTime)
    const firstTime = lastTime - nodesStore.pingHistoryWindowMs
    const segmentSize = Math.max(1, (lastTime - firstTime) / barCount)

    const bars: NodePingBar[] = []
    // Store histories are sorted: consume each sample once instead of rescanning for every bar.
    let pointIndex = 0
    for (let index = 0; index < barCount; index++) {
      const segmentStart = firstTime + index * segmentSize
      const segmentEnd = index === barCount - 1
        ? lastTime + 1
        : segmentStart + segmentSize
      // The preceding sample may still cover the beginning of this segment.
      const segmentPoints = pointIndex > 0
        ? [points[pointIndex - 1]!]
        : []
      while (pointIndex < points.length) {
        const point = points[pointIndex]!
        const time = point.timeMs
        if (time >= segmentEnd)
          break
        segmentPoints.push(point)
        pointIndex++
      }

      const timeRange = `${formatBarTime(segmentStart)} - ${formatBarTime(segmentEnd)}`
      if (metric === 'latency') {
        const summary = pingLatencySummary(segmentPoints, segmentEnd, nodesStore.pingSampleIntervalMs, segmentStart)
        bars.push({
          key: `${metric}-${index}`,
          className: !summary.timedOut && summary.value === null
            ? 'bg-muted-foreground/15'
            : '',
          color: summary.timedOut
            ? TIMEOUT_BAR_COLOR
            : summary.value !== null
              ? getLatencyBarColor(summary.value)
              : undefined,
          tooltip: `${timeRange} · ${summary.timedOut
            ? '超时'
            : summary.value === null
              ? 'N/A'
              : `${Math.round(summary.value)} ms`}`,
        })
      }
      else {
        const value = pingAverage(segmentPoints, 'loss', segmentEnd, nodesStore.pingSampleIntervalMs, segmentStart)
        bars.push({
          key: `${metric}-${index}`,
          className: value === null
            ? 'bg-muted-foreground/15'
            : '',
          color: value !== null
            ? getLossBarColor(value)
            : undefined,
          tooltip: `${timeRange} · ${value === null
            ? 'N/A'
            : `${Number(value.toFixed(1))}%`}`,
        })
      }
    }

    // New samples can leave every displayed value unchanged; avoid invalidating the row in that case.
    if (previous?.length === bars.length && bars.every((bar, index) => {
      const old = previous[index]!
      return bar.key === old.key && bar.className === old.className && bar.color === old.color && bar.tooltip === old.tooltip
    })) {
      return previous
    }
    return bars
  }

  const latencyBars = computed<NodePingBar[]>(previous => buildPingBars('latency', previous))
  const lossBars = computed<NodePingBar[]>(previous => buildPingBars('loss', previous))
  const latencyRenderBars = computed(() => latencyBars.value.length
    ? latencyBars.value
    : getEmptyPingBars('latency', nodesStore.pingHistoryBarCount))
  const lossRenderBars = computed(() => lossBars.value.length
    ? lossBars.value
    : getEmptyPingBars('loss', nodesStore.pingHistoryBarCount))

  const latestPing = computed(() => nodesStore.nodesByUuid.get(toValue(uuid))?.ping?.[toValue(line)])
  const latestLatency = computed(() => {
    const latest = latestPing.value
    return latest && Number.isFinite(latest.latest) && latest.latest >= 0 && latest.loss !== 100
      ? latest.latest
      : null
  })

  const latencyDisplay = computed(() => {
    const latest = latestPing.value
    if (latest && (latest.latest < 0 || latest.loss === 100))
      return '超时'
    return latestLatency.value !== null
      ? `${Math.round(latestLatency.value)} ms`
      : '--'
  })

  const lossDisplay = computed(() => avgLoss.value === null
    ? '--'
    : `${avgLoss.value.toFixed(1)}%`)

  return {
    latencyRenderBars,
    lossRenderBars,
    latestLatency,
    latencyDisplay,
    lossDisplay,
    latencyPanelTooltip: '最新延迟',
    lossPanelTooltip: '平均丢包',
  }
}
