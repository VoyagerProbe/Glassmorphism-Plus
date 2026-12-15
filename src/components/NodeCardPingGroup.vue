<script setup lang="ts">
import type { PingLane } from '@/utils/nodeCardPingModes'
import { computed } from 'vue'
import NodeCardPingModes from '@/components/NodeCardPingModes.vue'
import NodeCardPingTaskStrip from '@/components/NodeCardPingTaskStrip.vue'
import PingMetricMarker from '@/components/PingMetricMarker.vue'
import { useNodeCardPingTaskCatalog } from '@/composables/useNodeCardPingTaskCatalog'
import { useNodeMultiPingStats } from '@/composables/useNodeMultiPingStats'
import { getAuthSessionRevision } from '@/services/auth.service'
import { useAppStore } from '@/stores/app'
import { resolveNodeCardPingDisplay } from '@/utils/nodeCardPingConfig'
import { parsePingTimestampMs } from '@/utils/pingTime'

const props = defineProps<{
  nodeUuid: string
  nodeName: string
  nodeCreatedAt?: string
  size: 'mini' | 'compact' | 'comfortable' | 'large'
  online: boolean
  enabled: boolean
}>()

const emit = defineEmits<{
  click: [taskId?: number]
}>()

const appStore = useAppStore()
const catalog = useNodeCardPingTaskCatalog()
const eventSession = computed(() => appStore.nodeCardPingDisplayMode !== 'classic' ? getAuthSessionRevision() : undefined)
const resolution = computed(() => resolveNodeCardPingDisplay(
  appStore.nodeCardMultiPingRuntimeConfig,
  props.nodeUuid,
  catalog.tasks.value,
))
const configuredCount = computed(() => resolution.value.displayCount)
// Only resolved catalog pairs qualify. A known reassignment or recording
// restart invalidates older anchors, unlike changing the visible time span.
type Assigned = Map<number, { identity: string, floor: number }>
const bindings = computed<Assigned | null>((previous) => {
  if (!catalog.loaded.value)
    return null
  const current: Assigned = new Map()
  if (catalog.error.value || appStore.publicSettings?.record_enabled === false || appStore.publicSettings?.ping_record_preserve_time === 0)
    return current
  const created = parsePingTimestampMs(props.nodeCreatedAt) ?? 0
  for (const task of resolution.value.tasks) {
    const identity = JSON.stringify([resolution.value.nodeUuid, task.type, task.interval])
    const prior = previous?.get(task.id)
    const since = prior?.identity === identity ? prior.floor : previous ? Date.now() : 0
    current.set(task.id, { identity, floor: Math.max(created, since) })
  }
  return current
})
const effectiveTasks = computed(() => {
  const assigned = bindings.value
  return resolution.value.tasks.map(task => ({
    taskId: task.id,
    taskName: task.name,
    intervalSeconds: task.interval,
    trendBindingFloor: appStore.nodeCardPingDisplayMode === 'timeline' ? assigned?.get(task.id)?.floor : undefined,
  }))
})
const { snapshotsByTaskId } = useNodeMultiPingStats(
  () => props.nodeUuid,
  effectiveTasks,
  {
    enabled: () => props.enabled && catalog.loaded.value && appStore.publicSettings?.record_enabled !== false
      && appStore.publicSettings?.ping_record_preserve_time !== 0,
    spec: () => appStore.nodeCardPingWindow,
    retention: () => appStore.publicSettings?.ping_record_preserve_time,
    eventSession,
    retainSnapshotWhenDisabled: () => appStore.publicSettings?.record_enabled !== false
      && appStore.publicSettings?.ping_record_preserve_time !== 0,
  },
)

const resolvedTaskById = computed(() => new Map(resolution.value.tasks.map(task => [task.id, task])))
const displaySlots = computed(() => Array.from({ length: configuredCount.value }, (_, slotIndex) => {
  const taskId = resolution.value.configuredTaskSlots[slotIndex] ?? null
  const task = taskId === null ? undefined : resolvedTaskById.value.get(taskId)
  const reason = catalog.error.value
    ? '更新失败'
    : (taskId === null
        ? '未配置'
        : resolution.value.deletedTaskIds.includes(taskId)
          ? '配置失效'
          : resolution.value.unassignedTaskIds.includes(taskId)
            ? '任务失效'
            : '暂无采样')
  return { slotIndex, taskId, task, reason }
}))
const placeholderCount = computed(() => catalog.loaded.value || catalog.error.value
  ? 0
  : Math.max(1, configuredCount.value))
const placeholderBars = Array.from({ length: 20 }, (_, index) => index)

// Retained snapshots may outlive an inactive card. Never join by name or slot.
const lanes = computed<PingLane[]>(() => displaySlots.value.map(({ task, slotIndex, taskId, reason }) => {
  if (!task || placeholderCount.value || catalog.error.value) {
    const unavailable = placeholderCount.value ? '加载中' : reason
    // Only resolved, intentionally unused slots can be omitted. A task
    // assigned to other nodes in a partial global group isn't expected here.
    const vacant = !placeholderCount.value && !catalog.error.value
      && (taskId === null || (resolution.value.coverage === 'partial'
        && resolution.value.unassignedTaskIds.includes(taskId)))
    return { key: `empty:${slotIndex}:${taskId}`, name: unavailable, unavailable, vacant }
  }
  const snapshot = snapshotsByTaskId.value.get(String(task.id))
  return {
    key: String(task.id),
    nodeUuid: resolution.value.nodeUuid,
    createdAt: parsePingTimestampMs(props.nodeCreatedAt),
    eventSession: eventSession.value,
    intervalSeconds: task.interval,
    name: task.name || `Ping ${task.id}`,
    taskId: task.id,
    snapshot: snapshot?.nodeUuid === resolution.value.nodeUuid && snapshot.taskId === String(task.id)
      ? snapshot
      : undefined,
  }
}))

function handleUnavailableSlotClick(): void {
  if (catalog.error.value) {
    void catalog.retry()
    return
  }
  emit('click')
}
</script>

<template>
  <div
    class="node-card-ping-group min-w-0"
    :data-node-ping-task-count="effectiveTasks.length"
    :data-node-ping-display-count="configuredCount"
    :data-node-ping-coverage="resolution.coverage"
  >
    <NodeCardPingModes
      v-if="appStore.nodeCardPingDisplayMode !== 'classic'"
      :mode="appStore.nodeCardPingDisplayMode"
      :node-uuid="nodeUuid"
      :lanes="lanes"
      :size="size"
      :online="online"
      @open="emit('click', $event)"
      @unavailable="handleUnavailableSlotClick"
    />
    <div v-else-if="placeholderCount" class="grid gap-1.5" aria-label="正在加载探测任务">
      <div
        v-for="slot in placeholderCount"
        :key="slot"
        class="node-card-ping-task-strip min-w-0 rounded-lg bg-slate-500/8 text-[10px] text-muted-foreground motion-reduce:animate-none sm:text-[11px]"
        :class="!appStore.disablePageAnimation && 'animate-pulse'"
        :data-node-ping-size="size"
        data-node-ping-placeholder
        data-node-ping-task-placeholder
      >
        <span class="node-card-ping-task-header truncate">探测任务 {{ slot }} · 等待采样</span>
        <span class="node-card-ping-trend-row" data-node-ping-panel="latency">
          <PingMetricMarker metric="latency" />
          <span class="node-card-ping-bucket-grid" data-node-ping-bars="latency">
            <span v-for="bar in placeholderBars" :key="`pending-latency-${bar}`" class="node-card-ping-bucket-hitbox" data-node-ping-bar data-node-ping-state="pending" data-node-ping-severity="waiting"><i class="node-card-ping-bucket-fill" data-node-ping-bucket-fill /></span>
          </span>
        </span>
        <span class="node-card-ping-trend-row" data-node-ping-panel="loss">
          <PingMetricMarker metric="loss" />
          <span class="node-card-ping-bucket-grid" data-node-ping-bars="loss">
            <span v-for="bar in placeholderBars" :key="`pending-loss-${bar}`" class="node-card-ping-bucket-hitbox" data-node-ping-bar data-node-ping-state="pending" data-node-ping-severity="waiting"><i class="node-card-ping-bucket-fill" data-node-ping-bucket-fill /></span>
          </span>
        </span>
      </div>
    </div>
    <div v-else class="grid gap-1.5">
      <template v-for="slot in displaySlots" :key="`${slot.slotIndex}-${slot.taskId ?? 'empty'}`">
        <NodeCardPingTaskStrip
          v-if="slot.task"
          :task-id="Number(slot.task.id)"
          :task-name="slot.task.name || `Ping ${slot.task.id}`"
          :snapshot="snapshotsByTaskId.get(String(slot.task.id))"
          :size="size"
          :online="online"
          @click="emit('click')"
        />
        <button
          v-else
          type="button"
          class="node-card-ping-task-strip min-w-0 rounded-lg bg-slate-500/5 text-left text-[10px] text-muted-foreground sm:text-[11px]"
          :data-node-ping-size="size"
          :title="`${nodeName}：${slot.reason}`"
          :data-node-ping-invalid-slot="slot.slotIndex + 1"
          @click.stop="handleUnavailableSlotClick"
        >
          <span class="node-card-ping-task-header flex min-w-0 items-center gap-1.5"><span class="size-1.5 shrink-0 rounded-full" :class="catalog.error.value ? 'bg-destructive' : 'bg-amber-500'" /><span class="min-w-0 flex-1 truncate">探测任务 {{ slot.slotIndex + 1 }}</span><span class="shrink-0">{{ slot.reason }}</span></span>
          <span class="node-card-ping-trend-row" data-node-ping-panel="latency"><PingMetricMarker metric="latency" /><span class="node-card-ping-bucket-grid" data-node-ping-bars="latency"><span v-for="bar in placeholderBars" :key="`latency-${bar}`" class="node-card-ping-bucket-hitbox" data-node-ping-bar :data-node-ping-state="catalog.error.value ? 'error' : 'invalid'" :data-node-ping-severity="catalog.error.value ? 'error' : 'neutral'"><i class="node-card-ping-bucket-fill" data-node-ping-bucket-fill /></span></span></span>
          <span class="node-card-ping-trend-row" data-node-ping-panel="loss"><PingMetricMarker metric="loss" /><span class="node-card-ping-bucket-grid" data-node-ping-bars="loss"><span v-for="bar in placeholderBars" :key="`loss-${bar}`" class="node-card-ping-bucket-hitbox" data-node-ping-bar :data-node-ping-state="catalog.error.value ? 'error' : 'invalid'" :data-node-ping-severity="catalog.error.value ? 'error' : 'neutral'"><i class="node-card-ping-bucket-fill" data-node-ping-bucket-fill /></span></span></span>
        </button>
      </template>
    </div>
  </div>
</template>
