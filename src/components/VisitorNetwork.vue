<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import { computed, onDeactivated, onScopeDispose, ref } from 'vue'
import { useHomeVisitorNetwork } from '@/composables/useVisitorNetwork'
import { pingCardIcons } from '@/constants/pingCardIcons'
import { scoringSource } from '@/services/visitor-network.service'
import { useAppStore } from '@/stores/app'
import { registerVisitorIcons } from '@/utils/visitorIcons'

registerVisitorIcons()
const app = useAppStore()
const { exits, primary, profile, rating, busy, refresh, providers } = useHomeVisitorNetwork()
const english = computed(() => app.lang === 'en-US')
const title = computed(() => english.value ? 'Visitor network' : '访客网络')
const families = ['IPv4', 'IPv6'] as const
const loading = computed(() => english.value ? 'Loading…' : '获取中…')
const missing = computed(() => english.value ? 'Not obtained' : '未获取')
const address = computed(() => primary.value?.ip ?? (busy.value.IPv4 || busy.value.IPv6
  ? loading.value
  : english.value ? 'IP unavailable' : 'IP 未获取'))
const dual = computed(() => !!exits.value.IPv4 && !!exits.value.IPv6)
const protocols = computed(() => dual.value ? 'IPv4 + IPv6' : primary.value?.family)
const messages = {
  'waiting': ['等待地址', 'Waiting for address'],
  'format': ['响应格式无效', 'Invalid response'],
  'loading': ['评分中', 'Scoring'],
  'limited': ['请求受限，请稍后再试', 'Rate limited; try later'],
  'service': ['评分服务暂不可用', 'Service unavailable'],
  'mismatch': ['返回地址与主地址不符', 'Address mismatch'],
  'field': ['评分字段无效', 'Invalid score data'],
  'timeout': ['评分请求超时', 'Scoring timed out'],
  'network': ['网络或跨域请求失败', 'Network or cross-origin error'],
  'no-address': ['未取得公网地址，请检查网络或访问策略', 'No public IP; check network or policy'],
  'ok': ['', ''],
  'partial': ['资料不完整', 'Incomplete data'],
} as const
const status = computed(() => messages[rating.value.state][english.value ? 1 : 0])
const score = computed(() => 'value' in rating.value ? rating.value.value : null)
const source = computed(() => score.value === null ? '—' : scoringSource)
const direction = computed(() => english.value ? 'Higher is better' : '越高越好')
const tone = computed(() => {
  const value = score.value
  if (value === null)
    return 'moderate'
  return value >= 75 ? 'rated' : value < 60 ? 'caution' : 'moderate'
})
const querying = computed(() => rating.value.state === 'waiting' || rating.value.state === 'loading')
const badge = computed(() => {
  if (score.value !== null)
    return `${english.value ? 'Purity' : '纯净'} ${score.value}`
  return querying.value ? '…' : '—'
})
const fields = computed(() => [
  [english.value ? 'Location' : '归属地', profile.value.location],
  [english.value ? 'Provider' : '运营商', profile.value.org],
  ['ASN', profile.value.asn],
  [english.value ? 'Network' : '网络类型', profile.value.networkType],
  [english.value ? 'Score source' : '评分来源', source.value],
] as const)

const summary = computed(() => [title.value, address.value, primary.value?.family, badge.value, ...(score.value === null ? [] : [source.value, direction.value]), status.value].filter(Boolean).join(' · '))

// Optional line breaks after groups, never inside a double colon.
// Clipboard writes still use the unmodified address.
const addressGroupPattern = /[^:]*:+|[^:]+$/gu
function addressGroups(ip = '') {
  return ip.match(addressGroupPattern) ?? []
}

const open = ref(false)
const copied = ref('')
let feedbackTimer: number | undefined
async function copyAddress(event: MouseEvent, family: typeof families[number]) {
  const exit = exits.value[family]
  const button = event.currentTarget as HTMLButtonElement
  if (!exit)
    return
  try {
    await navigator.clipboard.writeText(exit.ip)
    if (exit !== exits.value[family] || !open.value)
      return
    copied.value = family
    window.clearTimeout(feedbackTimer)
    feedbackTimer = window.setTimeout(() => {
      copied.value = ''
    }, 1500)
  }
  catch {
    // On non-secure origins the browser can still copy a manual selection.
    if (exit === exits.value[family])
      window.getSelection()?.selectAllChildren(button)
  }
}

const anchor = ref<HTMLButtonElement>()
const panel = ref<HTMLElement>()
let closeTimer: number | undefined
function stay() {
  window.clearTimeout(closeTimer)
}

function enter(event: PointerEvent) {
  stay()
  if (event.pointerType === 'mouse' && !event.buttons)
    open.value = true
}

function leave(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || event.buttons)
    return
  stay()
  closeTimer = window.setTimeout(() => {
    if (!panel.value?.contains(document.activeElement) && !anchor.value?.matches(':focus-visible'))
      open.value = false
  }, 220)
}

function focusTrigger() {
  if (anchor.value?.matches(':focus-visible'))
    open.value = true
}

function enterPanel(event: KeyboardEvent) {
  if (open.value && panel.value) {
    event.preventDefault()
    panel.value.focus({ preventScroll: true })
  }
}

function close() {
  stay()
  open.value = false
}

function escape() {
  anchor.value?.focus({ preventScroll: true })
  close()
}

onDeactivated(close)
onScopeDispose(() => {
  stay()
  window.clearTimeout(feedbackTimer)
})
</script>

<template>
  <div class="visitor-slot">
    <PopoverRoot v-model:open="open">
      <PopoverTrigger as-child>
        <button
          ref="anchor" type="button" class="visitor-trigger rounded-md bg-background/50 backdrop-blur-xl text-xs"
          :aria-label="summary"
          @pointerenter="enter" @pointerleave="leave" @focus="focusTrigger"
          @keydown.tab.exact="enterPanel" @keydown.down="enterPanel" @keydown.esc.prevent="close"
        >
          <Icon icon="icon-park-outline:earth" width="15" height="15" aria-hidden="true" />
          <span dir="ltr" class="min-w-0 flex-1 truncate text-left font-semibold">{{ address }}</span>
          <span class="visitor-badge" aria-live="polite" :class="tone">{{ badge }}</span>
        </button>
      </PopoverTrigger>
      <PopoverPortal>
        <PopoverContent
          data-slot="data-tooltip-content"
          side="bottom" align="start" :side-offset="6" :collision-padding="10"
          sticky="always" position-strategy="fixed" hide-when-detached
          class="visitor-popover pointer-events-auto z-50 rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-xl"
          @open-auto-focus.prevent @close-auto-focus.prevent
          @escape-key-down="escape" @pointerenter="stay" @pointerleave="leave"
        >
          <div ref="panel" tabindex="-1" class="outline-none" @keydown.shift.tab.self.prevent="escape">
            <div class="visitor-head flex items-start gap-2 border-b border-border pb-1.5">
              <Icon icon="icon-park-outline:earth" width="15" height="15" class="text-selection" aria-hidden="true" />
              {{ title }}
              <span class="ml-auto text-xs font-normal text-muted-foreground">{{ protocols }}</span>
              <button type="button" class="shrink-0 p-0.5" :aria-label="english ? 'Close' : '关闭'" @click="escape">
                <Icon :icon="pingCardIcons.close" width="16" height="16" aria-hidden="true" />
              </button>
            </div>
            <dl class="visitor-fields">
              <template v-for="family in families" :key="family">
                <dt>{{ family }}<span v-if="copied === family" role="status"> · {{ english ? 'Copied' : '已复制' }}</span></dt>
                <dd dir="ltr">
                  <button
                    v-if="exits[family]" type="button" class="address-value"
                    :title="english ? 'Copy address' : '复制地址'"
                    @click="copyAddress($event, family)"
                  >
                    <bdi dir="ltr"><template v-for="(group, index) in addressGroups(exits[family]?.ip)" :key="index"><wbr v-if="index">{{ group }}</template></bdi>
                  </button>
                  <span v-else>{{ busy[family] ? loading : missing }}</span>
                </dd>
              </template>
              <template v-for="[key, value] in fields" :key="key">
                <dt>{{ key }}</dt>
                <dd>{{ value || '—' }}</dd>
              </template>
            </dl>
            <dl class="visitor-fields visitor-score border-t border-border">
              <dt>
                {{ english ? 'IP purity' : 'IP 纯净度' }}<template v-if="primary">
                  · {{ primary.family }}
                </template>
              </dt>
              <dd aria-live="polite">
                <strong v-if="score !== null" :class="tone">{{ score }} / 100</strong>
                <strong v-else class="moderate">{{ querying ? loading : english ? 'Unrated' : '未评分' }}</strong>
                <span v-if="score !== null" class="block">{{ direction }}{{ status ? ` · ${status}` : '' }}</span>
                <span v-else class="block">{{ status }}</span>
              </dd>
            </dl>
            <div class="mt-2 grid gap-1.5 border-t border-border pt-2 text-muted-foreground">
              <p v-if="providers.length" dir="ltr" class="provider-names">
                {{ providers.join(' · ') }}
              </p>
              <button type="button" class="refresh" @click="copied = ''; refresh(true)">
                {{ english ? 'Refresh IP' : '刷新地址' }}
              </button>
            </div>
          </div>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
  </div>
</template>

<style scoped>
.visitor-slot {
  container: visitor / inline-size;
  width: 11rem;
  flex: 0 1 11rem;
  min-width: 5rem;
  margin-inline-end: auto;
}
.visitor-trigger {
  display: flex;
  width: 100%;
  height: 2rem;
  align-items: center;
  gap: 6px;
  padding-inline: 8px 6px;
  border: 1px solid var(--border);
  color: var(--foreground);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.visitor-trigger svg {
  flex: none;
}
.visitor-trigger:is(:hover, :focus-visible, [aria-expanded='true']) {
  border-color: var(--selection);
}
.visitor-badge {
  flex: none;
  padding-inline: 5px;
  border-radius: 5px;
  font-weight: 600;
  color: var(--muted-foreground);
  background: color-mix(in srgb, currentColor 10%, transparent);
}
.visitor-trigger svg,
.rated {
  color: var(--selection);
}
.moderate {
  color: var(--muted-foreground);
}
.caution {
  color: color-mix(in srgb, var(--destructive) 80%, var(--foreground));
}
.visitor-trigger:has(.rated) {
  border-color: color-mix(in srgb, var(--selection) 32%, var(--border));
}
@container node-toolbar (width >= 40rem) {
  .visitor-slot {
    /* Match the address font. Reserve 12 digits, three dots and 3px of rounding room. */
    font-size: var(--text-xs);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    --address-width: calc(12ch + 0.75em + 3px);
    --score-width: calc(5em + 10px);
    /* Globe (15), gaps (12), padding (14) and borders (2). */
    width: calc(43px + var(--address-width) + var(--score-width));
    flex: none;
  }
  .visitor-badge {
    width: var(--score-width);
    text-align: center;
  }
}
/* On the wrapped row the controls keep their touch targets. Only the
   address can truncate; the popover and copy action use the full value. */
@container node-toolbar (width < 40rem) {
  @container visitor (width < 10.5rem) {
    .visitor-trigger {
      gap: 4px;
      padding-inline: 4px;
    }
  }
  @container visitor (width < 9rem) {
    .visitor-trigger svg {
      display: none;
    }
  }
  .visitor-slot {
    width: 100%;
    min-width: 0;
    margin-inline-end: 0;
  }
  .visitor-trigger {
    min-width: 0;
    max-width: none;
    padding-inline: 8px;
  }
  .visitor-trigger [dir='ltr'] {
    flex: 1 1 auto;
    font-family: 'Helvetica Neue', Arial, 'Liberation Sans', sans-serif;
    font-size: 12.5px;
    letter-spacing: normal;
  }
  .visitor-badge {
    font-size: 11px;
    padding-inline: 4px;
    white-space: nowrap;
  }
  @container visitor (width <= 201px) {
    .visitor-trigger {
      padding-inline: 5px;
      gap: 4px;
    }
    .visitor-trigger svg {
      width: 13px;
      height: 13px;
    }
    .visitor-trigger [dir='ltr'] {
      font-size: 12px;
    }
    .visitor-badge {
      font-size: 10.5px;
      padding-inline: 3px;
    }
  }
  @container visitor (width <= 181px) {
    .visitor-trigger svg {
      display: none;
    }
    .visitor-trigger {
      padding-inline: 4px;
    }
  }
  @container visitor (width <= 159px) {
    .visitor-trigger {
      padding-inline: 2px;
      gap: 2px;
    }
    .visitor-badge {
      padding-inline: 1.5px;
    }
  }
}
@supports not (container-type: inline-size) {
  @media (max-width: 639px) {
    .visitor-slot {
      flex: 1 1 0;
      min-width: 0;
    }
    .visitor-trigger {
      gap: 2px;
      padding-inline: 2px;
    }
    .visitor-trigger [dir='ltr'] {
      font-size: 12px;
      font-family: Arial, sans-serif;
    }
    .visitor-badge {
      font-size: 10.5px;
      padding-inline: 1.5px;
    }
  }
  @media (max-width: 413px) {
    .visitor-trigger svg {
      display: none;
    }
  }
}
</style>

<style>
/* PopoverContent is portalled: the scope attribute lands on the positioner,
   not on the scrolling panel. Keep these rules local to its content class. */
.visitor-popover {
  width: min(364px, 100vw - 20px, var(--reka-popover-content-available-width, 100vw));
  min-width: 0;
  max-height: min(100dvh - 20px, var(--reka-popover-content-available-height, 100dvh));
  overflow-y: auto;
  overscroll-behavior: contain;
  white-space: normal;
  overflow-wrap: anywhere;
  line-height: 1.5;
  user-select: text;
  -webkit-user-select: text;
}
.visitor-popover .visitor-head {
  font-weight: 650;
  font-size: 1.083em;
}
.visitor-popover .visitor-fields {
  display: grid;
  grid-template-columns: min(5em, 29%) minmax(0, 1fr);
  align-items: start;
  grid-auto-rows: auto;
  gap: 4px 10px;
  padding-block: 8px;
  font-variant-numeric: tabular-nums;
}
.visitor-popover .visitor-score {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  padding-bottom: 0;
}
.visitor-popover :is(dt, dd, button, bdi, span, p) {
  min-width: 0;
  height: auto;
  line-height: 1.5;
  white-space: normal;
  overflow-wrap: anywhere;
}
.visitor-popover dt {
  color: var(--muted-foreground);
}
.visitor-popover dd,
.visitor-popover .address-value {
  text-align: right;
}
.visitor-popover .address-value,
.visitor-popover bdi {
  display: block;
  width: 100%;
  font-family: ui-monospace, Consolas, monospace;
  letter-spacing: normal;
  user-select: text;
  -webkit-user-select: text;
}
.visitor-popover .provider-names {
  font-size: 0.96em;
  font-weight: 450;
  line-height: 1.55;
}
.visitor-popover .refresh {
  justify-self: start;
  color: var(--popover-foreground);
  text-decoration: underline;
  text-underline-offset: 2px;
}
</style>
