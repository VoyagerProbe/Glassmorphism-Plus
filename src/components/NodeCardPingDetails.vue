<script setup lang="ts">
import type { NodeCardPingPairSnapshot } from '@/types/node-card-ping'
import type { PingTaskDescription } from '@/utils/pingTaskSummary'
import { computed } from 'vue'
import { pingValueDisplay } from '@/utils/nodeCardPingModes'
import { formatClassicLoss } from '@/utils/pingTaskSummary'

const props = defineProps<{
  taskId: number
  taskName: string
  snapshot?: NodeCardPingPairSnapshot
  current: PingTaskDescription
  classic?: boolean
  hideStatus?: boolean
  gapLabel?: string
  averageUnreachable?: boolean
  eventLine?: boolean
}>()

const latest = computed(() => props.classic
  ? undefined
  : pingValueDisplay(
      props.current.currentUnreachable,
      props.current.loss,
      props.gapLabel,
    ))
const average = computed(() => props.classic
  ? undefined
  : pingValueDisplay(
      !!props.averageUnreachable,
      props.snapshot?.avgLoss,
      props.gapLabel,
    ))
const missing = computed(() => props.eventLine ? '—' : '-')
const tooltipLatencyText = computed(() => props.current.currentUnreachable
  ? '不可达'
  : props.current.latency === null ? missing.value : `${Math.round(props.current.latency)} ms`)
const tooltipLossText = computed(() => {
  const loss = props.current.loss
  if (loss === null)
    return missing.value
  return latest.value?.lossLabel ?? formatClassicLoss(loss)
})
const averageLatencyText = computed(() => props.snapshot?.avgLatency === null || props.snapshot?.avgLatency === undefined
  ? props.averageUnreachable ? '不可达' : missing.value
  : `${Math.round(props.snapshot.avgLatency)} ms`)
const averageLossText = computed(() => props.snapshot?.avgLoss === null || props.snapshot?.avgLoss === undefined
  ? missing.value
  : average.value?.lossLabel ?? `${props.snapshot.avgLoss.toFixed(1)}%`)
const latestSampleText = computed(() => props.snapshot?.latestSampleAt
  ? new Date(props.snapshot.latestSampleAt).toLocaleString()
  : missing.value)
const sourceText = computed(() => props.snapshot?.source
  ? props.snapshot.source === 'metric' ? '指标存储' : '同任务兼容接口'
  : missing.value)
</script>

<template>
  <div class="node-card-ping-task-tooltip-name">
    {{ taskName }}
  </div>
  <dl class="node-card-ping-task-tooltip-grid">
    <dt>任务 ID</dt><dd>{{ taskId }}</dd>
    <dt>当前延迟</dt><dd :data-tone="latest?.latencyTone">
      {{ gapLabel ?? tooltipLatencyText }}
    </dd>
    <dt>当前丢包</dt><dd :data-tone="latest?.lossTone" :data-ping-loss-ink="latest?.lossInk">
      {{ gapLabel ?? tooltipLossText }}
    </dd>
    <template v-if="!eventLine && !hideStatus">
      <dt>当前状态</dt><dd :data-tone="latest?.latencyTone">
        {{ gapLabel ?? current.accessibleStatusText }}
      </dd>
    </template>
    <dt>窗口平均延迟</dt><dd :data-tone="average?.latencyTone">
      {{ gapLabel ?? averageLatencyText }}
    </dd>
    <dt>窗口平均丢包</dt><dd :data-tone="average?.lossTone" :data-ping-loss-ink="average?.lossInk">
      {{ gapLabel ?? averageLossText }}
    </dd>
    <dt>最新真实样本</dt><dd>{{ latestSampleText }}</dd>
    <dt>数据来源</dt><dd>{{ sourceText }}</dd>
    <template v-if="snapshot?.coverageNote">
      <dt>历史范围</dt><dd class="node-card-ping-tooltip-wrap">
        {{ snapshot.coverageNote }}
      </dd>
    </template>
    <template v-if="!eventLine && snapshot?.error">
      <dt>刷新信息</dt><dd class="node-card-ping-tooltip-wrap">
        {{ snapshot.error }}
      </dd>
    </template>
  </dl>
</template>
