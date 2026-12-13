<script setup lang="ts">
import type { NodeCardPingPairSnapshot } from '@/types/node-card-ping'
import type { PingTaskDescription } from '@/utils/pingTaskSummary'
import { Icon } from '@iconify/vue'
import NodeCardPingDetails from '@/components/NodeCardPingDetails.vue'
import { DataTooltip } from '@/components/ui/data-tooltip'
import { pingCardIcons } from '@/constants/pingCardIcons'

const props = defineProps<{
  taskId: number
  taskName: string
  snapshot?: NodeCardPingPairSnapshot
  current: PingTaskDescription
  classic?: boolean
  hideStatus?: boolean
  gapLabel?: string
  averageUnreachable?: boolean
}>()
</script>

<template>
  <DataTooltip as="span" placement="top" open-on-click content-class="node-card-ping-task-tooltip" class="node-card-ping-info-tooltip">
    <button
      type="button"
      class="node-card-ping-info-trigger inline-flex size-4 items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-selection"
      aria-label="查看该 Ping 任务详情"
      @click.stop
    >
      <Icon :icon="classic ? 'tabler:info-circle' : pingCardIcons.info" width="12" height="12" />
    </button>
    <template #content>
      <NodeCardPingDetails v-bind="props" />
    </template>
  </DataTooltip>
</template>
