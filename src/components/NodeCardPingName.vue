<script setup lang="ts">
import type { PingRow } from '@/utils/nodeCardPingModes'
import { TooltipContent, TooltipPortal, TooltipProvider, TooltipRoot, TooltipTrigger } from 'reka-ui'
import { onBeforeUnmount, onDeactivated, ref, watch } from 'vue'
import NodeCardPingDetails from '@/components/NodeCardPingDetails.vue'

defineProps<{
  row: PingRow
  taskId: number
  label: string
  waitingLabel?: string
}>()
const emit = defineEmits<{ open: [] }>()
const anchor = ref<HTMLButtonElement | null>(null)
const visible = ref(false)
const pressing = ref(false)
let hold: ReturnType<typeof setTimeout> | undefined
let start: { id: number, x: number, y: number } | undefined
let suppressClick = false

function finish() {
  clearTimeout(hold)
  start = undefined
  pressing.value = false
}

function dismiss() {
  if (pressing.value)
    suppressClick = true
  finish()
  visible.value = false
}

function begin(event: PointerEvent) {
  dismiss()
  suppressClick = !event.isPrimary
  if (event.pointerType !== 'touch' || suppressClick)
    return
  start = { id: event.pointerId, x: event.clientX, y: event.clientY }
  pressing.value = true
  hold = setTimeout(() => {
    suppressClick = true
    visible.value = true
  }, 450)
}

function move(event: PointerEvent) {
  if (start && (start.id !== event.pointerId || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8))
    dismiss()
}

function activate(event: MouseEvent) {
  // A fresh pointerdown or a keyboard activation starts a new gesture.
  if (suppressClick && (event.detail || (event as PointerEvent).pointerType === 'touch')) {
    event.preventDefault()
    return
  }
  dismiss()
  emit('open')
}

// The portal provides hover grace, aria-describedby and viewport collision handling.
// Listen outside the button only for the duration of a press or an open card.
watch(() => pressing.value || visible.value, (active, _, onCleanup) => {
  if (!active)
    return
  const controller = new AbortController()
  const options = { capture: true, signal: controller.signal }
  window.addEventListener('blur', dismiss, { signal: controller.signal })
  window.addEventListener('scroll', (event) => {
    if (!(event.target instanceof Element && event.target.closest('.node-card-ping-line-tooltip')))
      dismiss()
  }, options)
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape')
      dismiss()
  }, options)
  document.addEventListener('pointerdown', (event) => {
    if (pressing.value || !(event.target instanceof Element && event.target.closest('.node-card-ping-line-tooltip')))
      dismiss()
  }, options)
  function leaveForControl(event: Event) {
    const target = event.target
    if (target instanceof Element && !anchor.value?.contains(target)
      && target.closest('.ping-monitor :is(.ping-plot, .ping-events, button)')) {
      dismiss()
    }
  }
  document.addEventListener('pointerover', leaveForControl, options)
  document.addEventListener('focusin', leaveForControl, options)
  onCleanup(() => controller.abort())
}, { flush: 'sync' })

onBeforeUnmount(dismiss)
onDeactivated(dismiss)
</script>

<template>
  <TooltipProvider :delay-duration="0" :skip-delay-duration="0">
    <TooltipRoot v-model:open="visible" ignore-non-keyboard-focus disable-closing-trigger>
      <TooltipTrigger as-child>
        <button
          ref="anchor" type="button" class="line-title" :class="{ 'is-pending': !!waitingLabel }"
          :aria-label="waitingLabel ? `${label}，${waitingLabel}` : label"
          @pointerenter="($event.pointerType === 'mouse' && !$event.buttons) && (visible = true)"
          @pointerdown="begin" @pointermove="move" @pointerup="finish"
          @pointercancel="dismiss" @blur="dismiss"
          @contextmenu="(pressing || suppressClick) && $event.preventDefault()"
          @click.stop="activate"
        >
          <i class="node-card-ping-status-dot" :class="row.gapLabel ? 'no-sample-dot' : row.current.statusClass" aria-hidden="true" />
          <span class="line-name truncate">{{ row.name }}</span>
          <span v-if="row.state" class="line-state" :class="{ 'no-sample-value': row.gapLabel }">{{ row.state }}</span>
          <span v-if="waitingLabel" class="event-wait">{{ waitingLabel }}</span>
        </button>
      </TooltipTrigger>
      <TooltipPortal v-if="visible">
        <TooltipContent
          data-slot="data-tooltip-content"
          side="top" :side-offset="6" :collision-padding="8"
          sticky="always" position-strategy="fixed" hide-when-detached
          class="node-card-ping-task-tooltip node-card-ping-line-tooltip pointer-events-auto z-50 rounded-md border border-border bg-popover px-3 py-2 text-xs leading-4 text-popover-foreground shadow-xl"
        >
          <NodeCardPingDetails
            event-line :task-id="taskId" :task-name="row.name"
            :current="row.current" :snapshot="row.snapshot" :gap-label="row.gapLabel"
            :average-unreachable="row.summary.mark === 'outage'"
          />
        </TooltipContent>
      </TooltipPortal>
    </TooltipRoot>
  </TooltipProvider>
</template>
