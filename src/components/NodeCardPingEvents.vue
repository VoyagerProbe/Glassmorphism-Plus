<script setup lang="ts">
import type { PingEvent, PingRow, PingSelection } from '@/utils/nodeCardPingModes'
import { Icon } from '@iconify/vue'
import { computed, ref, watch } from 'vue'
import { pingCardIcons } from '@/constants/pingCardIcons'
import { matchesPingEvent, pingEvents } from '@/utils/nodeCardPingModes'

const props = defineProps<{
  title: string
  rows: PingRow[]
  selection: PingSelection | null
  pinned: boolean
  emptyState: string
  healthyLabel: string
  missingLabel: string
}>()
const emit = defineEmits<{
  inspect: [index: number]
  toggle: [index: number]
}>()

const log = computed(() => pingEvents(props.rows))
const pageSize = 3
const page = ref(1)
const pages = computed(() => Math.max(1, Math.ceil(log.value.items.length / pageSize)))
const visible = computed(() => log.value.items
  .slice((page.value - 1) * pageSize, page.value * pageSize)
  .map(item => ({ ...item, highlighted: matchesPingEvent(props.selection, item.period) })))
let anchor: string | undefined

function turn(next: number) {
  page.value = Math.max(1, Math.min(pages.value, next))
  anchor = page.value > 1 ? visible.value[0]?.id : undefined
  emit('inspect', -1)
}

watch(log, ({ items }) => {
  if (!anchor)
    return
  const found = items.findIndex(item => item.id === anchor)
  if (found < pageSize)
    turn(found < 0 ? page.value : 1)
  else
    page.value = Math.floor(found / pageSize) + 1
})

function describe(item: PingEvent) {
  return `${item.period.full}，${item.name}，${item.mark === 'missing' ? props.missingLabel : item.detail}`
}
</script>

<template>
  <section class="ping-events" :aria-label="title">
    <div class="report-title">
      <strong>{{ title }}</strong>
      <span class="totals">{{ log.periods }} 个时段 · {{ log.items.length }} 条记录</span>
      <div v-if="pages > 1" class="pager">
        <button type="button" :disabled="page <= 1" aria-label="上一页" @click="turn(page - 1)">
          <Icon :icon="pingCardIcons.previous" />
        </button>
        <span aria-live="polite">{{ page }} / {{ pages }}</span>
        <button type="button" :disabled="page >= pages" aria-label="下一页" @click="turn(page + 1)">
          <Icon :icon="pingCardIcons.next" />
        </button>
      </div>
    </div>
    <div v-if="log.items.length" class="log-grid">
      <div class="log-line captions">
        <span>时段</span><span>线路</span><span>平均延迟</span><span>丢包率</span>
      </div>
      <button
        v-for="item in visible"
        :key="item.id"
        type="button"
        class="log-line"
        :data-mark="item.mark"
        :aria-label="describe(item)"
        :title="describe(item)"
        :data-highlighted="item.highlighted ? 'true' : undefined"
        :aria-pressed="pinned && selection?.detail === true && item.highlighted"
        @pointerenter="$event.pointerType === 'mouse' && emit('inspect', item.index)"
        @pointerleave="emit('inspect', -1)"
        @focus="emit('inspect', item.index)"
        @blur="emit('inspect', -1)"
        @keydown.enter.stop
        @keydown.space.stop
        @click="emit('toggle', item.index)"
      >
        <span class="moment"><i class="symbol" aria-hidden="true" />{{ item.period.label }}</span>
        <span class="truncate">{{ item.name }}</span>
        <span :data-tone="item.latencyTone">{{ item.mark === 'missing' ? missingLabel : item.latencyLabel }}</span>
        <strong :data-tone="item.lossTone" :data-ping-loss-ink="item.lossInk">{{ item.mark === 'missing' ? missingLabel : item.lossLabel }}</strong>
      </button>
    </div>
    <div v-else class="empty-log surface">
      <span v-if="emptyState === 'healthy'" class="empty-state" data-mark="ok">
        <i class="symbol" aria-hidden="true" />{{ healthyLabel }}
      </span>
      <span v-else-if="emptyState" class="empty-state">{{ emptyState }}</span>
    </div>
  </section>
</template>
