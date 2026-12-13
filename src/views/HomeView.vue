<script setup lang="ts">
import type { PermissionKey } from '@/services/auth.service'
import type { HomeQuickControlKey } from '@/stores/app'
import type { NodeData } from '@/stores/nodes'
import { Icon } from '@iconify/vue'
import { useDebounceFn } from '@vueuse/core'
import { computed, defineAsyncComponent, nextTick, onActivated, onDeactivated, onMounted, onScopeDispose, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DeferredRender from '@/components/DeferredRender.vue'
import MarkdownRenderer from '@/components/MarkdownRenderer.vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Empty } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import VisitorNetwork from '@/components/VisitorNetwork.vue'
import { usePingCardLabels } from '@/composables/useNodeCardPingMode'
import { ensureNodeCardPingTaskCatalog } from '@/composables/useNodeCardPingTaskCatalog'
import { useVisitorAudit } from '@/composables/useVisitorAudit'
import { pingCardIcons } from '@/constants/pingCardIcons'
import { UI_CONFIG } from '@/constants/ui'
import { useAppStore } from '@/stores/app'
import { useNodesStore } from '@/stores/nodes'
import * as financeHelper from '@/utils/financeHelper'
import {
  getRealtimePeakSpeed,
  getRealtimeTotalSpeed,
  getTotalTraffic,
  isExpiringNode,
  isHighLoadNode,
} from '@/utils/nodeMetricsHelper'
import { isNodeMatchSearch } from '@/utils/nodeSearch'
import { isFreeNode } from '@/utils/tagHelper'

interface QuickControlOption {
  key: HomeQuickControlKey
  label: string
  icon: string
}

type HomeToolKey = 'nodes' | 'nodeCompare' | 'topology' | 'providerValue' | 'healthSummary' | 'snapshotExport' | 'auditLog'
type PrivateHomeToolKey = Exclude<HomeToolKey, 'nodes' | 'nodeCompare'>

interface HomeToolOption {
  key: Exclude<HomeToolKey, 'nodes'>
  label: string
  icon: string
  description: string
}

defineOptions({ name: 'HomeView' })

const AuditLogPanel = defineAsyncComponent(() => import('@/components/AuditLogPanel.vue'))
const HealthSummaryPanel = defineAsyncComponent(() => import('@/components/HealthSummaryPanel.vue'))
const NodeCard = defineAsyncComponent(() => import('@/components/NodeCard.vue'))
const NodeGeneralCards = defineAsyncComponent(() => import('@/components/NodeGeneralCards.vue'))
const NodeList = defineAsyncComponent(() => import('@/components/NodeList.vue'))
const NodeComparePanel = defineAsyncComponent(() => import('@/components/NodeComparePanel.vue'))
const PingMonitorDialog = defineAsyncComponent(() => import('@/components/PingMonitorDialog.vue'))
const NodeTopologyPanel = defineAsyncComponent(() => import('@/components/NodeTopologyPanel.vue'))
const ProviderValuePanel = defineAsyncComponent(() => import('@/components/ProviderValuePanel.vue'))
const SnapshotExportPanel = defineAsyncComponent(() => import('@/components/SnapshotExportPanel.vue'))
const NodePingBindingManager = defineAsyncComponent(() => import('@/components/NodePingBindingManager.vue'))
const PalettePanel = defineAsyncComponent(() => import('@/components/PalettePanel.vue'))
const PaletteReadOnlyPanel = defineAsyncComponent(() => import('@/components/PaletteReadOnlyPanel.vue'))

const nodeItemStaggerMs = UI_CONFIG.motion.staggerMs
const nodeItemStaggerLimit = UI_CONFIG.motion.staggerLimit
const denseNodeAppearThreshold = UI_CONFIG.motion.denseNodeAppearThreshold
const denseNodePingAnimationThreshold = UI_CONFIG.motion.denseNodePingAnimationThreshold

const appStore = useAppStore()
onDeactivated(() => appStore.clearPaletteNotice())
onScopeDispose(() => appStore.clearPaletteNotice())
const nodesStore = useNodesStore()
const router = useRouter()
const route = useRoute()
const { record: recordVisitorEvent } = useVisitorAudit()
const isViewActive = ref(true)
const pingSettingsView = 'pingsettings'
const legacyPingSettingsView = 'node-ping-bindings'
const isPingCenterView = computed(() => route.query.view === pingSettingsView || route.query.view === legacyPingSettingsView)
const usesNodeCardTaskCatalog = computed(() => {
  const runtime = appStore.nodeCardMultiPingRuntimeConfig
  return runtime.config.global.threeNetworkEnabled
    || runtime.config.global.taskIds[0] !== null
    || Object.values(runtime.config.nodes).some(nodeConfig => nodeConfig.mode === 'custom')
})

// Start the small public task-catalog request before async NodeCard instances
// mount. Otherwise legacy cards can fill the shared request pool first, and a
// paused telemetry refresh can starve catalog validation (and warm-cache
// hydration) for the one card that uses an explicit task.
watch(usesNodeCardTaskCatalog, (needed) => {
  if (needed)
    void ensureNodeCardPingTaskCatalog()
}, { immediate: true })

watch(() => route.query.view, (view) => {
  if (view !== legacyPingSettingsView)
    return

  const query = { ...route.query, view: pingSettingsView, pingtab: undefined }
  void router.replace({
    name: 'home',
    query,
  })
}, { immediate: true })

onActivated(() => {
  isViewActive.value = true
  nextTick(() => {
    if (appStore.homeScrollPosition > 0)
      window.scrollTo({ top: appStore.homeScrollPosition, behavior: 'instant' })
  })
})

onDeactivated(() => {
  isViewActive.value = false
  appStore.closePaletteEditor()
  appStore.homeScrollPosition = window.scrollY
})

const searchOpen = ref(false)
const searchBox = ref<HTMLElement>()
const searchText = ref('')
const debouncedSearchText = ref('')
const activeHomeTool = ref<HomeToolKey>('nodes')
const activeQuickControl = ref<HomeQuickControlKey | null>(null)
const exchangeRates = ref(financeHelper.DEFAULT_EXCHANGE_RATES)
const excludeFreeNodes = ref(true)
const pingDialog = ref<{ node: NodeData, taskId?: number } | null>(null)

const homeToolPermissionMap: Record<PrivateHomeToolKey, PermissionKey> = {
  topology: 'nodeTopology',
  providerValue: 'providerValue',
  healthSummary: 'healthSummary',
  snapshotExport: 'snapshotExport',
  auditLog: 'auditLog',
}

const quickControlDefinitions: Record<HomeQuickControlKey, QuickControlOption> = {
  favorite: { key: 'favorite', label: '收藏', icon: 'tabler:star' },
  monthlyCost: { key: 'monthlyCost', label: '月成本', icon: 'tabler:calendar-dollar' },
  totalTraffic: { key: 'totalTraffic', label: '总流量', icon: 'tabler:database' },
  upload: { key: 'upload', label: '上行', icon: 'tabler:chevron-up' },
  download: { key: 'download', label: '下行', icon: 'tabler:chevron-down' },
  peak: { key: 'peak', label: '峰值', icon: 'tabler:activity' },
  offline: { key: 'offline', label: '离线', icon: 'tabler:plug-connected-x' },
  highLoad: { key: 'highLoad', label: '高负载', icon: 'tabler:alert-triangle' },
  expiring: { key: 'expiring', label: '即将到期', icon: 'tabler:calendar-exclamation' },
}

const homeTools = computed<HomeToolOption[]>(() => {
  if (!appStore.homeToolsEnabled)
    return []

  const tools: HomeToolOption[] = [
    { key: 'nodeCompare', label: '对比', icon: 'tabler:columns-3', description: '最多四台节点实时横向对比' },
  ]
  if (!appStore.privateFeaturesAllowed)
    return tools

  return [...tools, { key: 'topology', label: '拓扑', icon: 'tabler:route', description: 'ASN / BGP / 上游根因' }, { key: 'providerValue', label: '性价比', icon: 'tabler:scale', description: '单机资源成本对比' }, { key: 'healthSummary', label: '健康', icon: 'tabler:heartbeat', description: '日周月历史健康概览' }, { key: 'snapshotExport', label: '导出', icon: 'tabler:download', description: 'CSV / JSON 数据快照' }, { key: 'auditLog', label: '日志', icon: 'tabler:list-details', description: '管理员操作审计日志' }]
})

const updateDebouncedSearch = useDebounceFn((value: string) => {
  debouncedSearchText.value = value
}, 300)

watch(searchText, (value) => {
  updateDebouncedSearch(value)
})

const groups = computed(() => [
  { tab: '全部节点', name: 'all' },
  ...nodesStore.groups.map(g => ({ tab: g, name: g })),
])

const quickControlKeys = computed<HomeQuickControlKey[]>(() => appStore.homeQuickControlOrder.filter(key => key !== 'monthlyCost'))
const quickControls = computed(() => quickControlKeys.value.map(key => quickControlDefinitions[key]))
const showQuickControls = computed(() => appStore.homeQuickControlsEnabled && quickControls.value.length > 0)

watch(
  () => [appStore.homeQuickControlOrder.join('|'), appStore.homeQuickControlsEnabled] as const,
  () => {
    if (!appStore.homeQuickControlsEnabled) {
      activeQuickControl.value = null
      return
    }

    if (activeQuickControl.value && !quickControlKeys.value.includes(activeQuickControl.value))
      activeQuickControl.value = null
  },
  { immediate: true },
)

onMounted(async () => {
  excludeFreeNodes.value = financeHelper.shouldExcludeFreeNodes()
  const { rates } = await financeHelper.getDailyExchangeRates()
  exchangeRates.value = rates
})

watch(
  () => nodesStore.groups,
  (gs) => {
    const cur = appStore.nodeSelectedGroup
    if (cur !== 'all' && !gs.includes(cur)) {
      appStore.nodeSelectedGroup = 'all'
    }
  },
  { immediate: true },
)

function getNodeMonthlyCostCNY(node: NodeData): number {
  if (excludeFreeNodes.value && isFreeNode(node))
    return 0

  return financeHelper.calculateMonthlyCostCNY(node, exchangeRates.value)
}

function sortNodesByComputedValue(nodes: NodeData[], selector: (node: NodeData) => number): NodeData[] {
  return nodes
    .map(node => ({ node, value: selector(node) }))
    .sort((a, b) => b.value - a.value)
    .map(item => item.node)
}

function placeOfflineNodesLast(nodes: NodeData[]): NodeData[] {
  if (!appStore.offlineNodesLast)
    return nodes

  return [...nodes].sort((a, b) => {
    if (a.online === b.online)
      return 0
    return a.online ? -1 : 1
  })
}

function getQuickControlNodes(nodes: NodeData[], control: HomeQuickControlKey | null): NodeData[] {
  let result: NodeData[]

  switch (control) {
    case 'favorite':
      return nodes.filter(node => appStore.isFavoriteNode(node.uuid))
    case 'monthlyCost':
      result = sortNodesByComputedValue(nodes, getNodeMonthlyCostCNY)
      break
    case 'totalTraffic':
      result = sortNodesByComputedValue(nodes, getTotalTraffic)
      break
    case 'upload':
      result = [...nodes].sort((a, b) => (b.net_out || 0) - (a.net_out || 0))
      break
    case 'download':
      result = [...nodes].sort((a, b) => (b.net_in || 0) - (a.net_in || 0))
      break
    case 'peak':
      result = sortNodesByComputedValue(nodes, getRealtimePeakSpeed)
      break
    case 'offline':
      return nodes.filter(node => !node.online)
    case 'highLoad':
      result = nodes.filter(node => isHighLoadNode(node, appStore.homeHighLoadThreshold))
      break
    case 'expiring':
      result = nodes.filter(node => isExpiringNode(node, appStore.homeExpiringDays))
      break
    default:
      result = nodes
      break
  }

  return placeOfflineNodesLast(result)
}

function getQuickControlCount(nodes: NodeData[], control: HomeQuickControlKey): number {
  switch (control) {
    case 'favorite':
      return nodes.reduce((count, node) => count + (appStore.isFavoriteNode(node.uuid) ? 1 : 0), 0)
    case 'offline':
      return nodes.reduce((count, node) => count + (node.online ? 0 : 1), 0)
    case 'highLoad':
      return nodes.reduce((count, node) => count + (isHighLoadNode(node, appStore.homeHighLoadThreshold) ? 1 : 0), 0)
    case 'expiring':
      return nodes.reduce((count, node) => count + (isExpiringNode(node, appStore.homeExpiringDays) ? 1 : 0), 0)
    default:
      return nodes.length
  }
}

const groupNodeList = computed(() => {
  const selectedGroup = appStore.nodeSelectedGroup
  if (selectedGroup === 'all')
    return nodesStore.visibleNodes
  return nodesStore.visibleNodes.filter(node => node.groups.includes(selectedGroup))
})

// A view switch must not discard the order chosen in the table.
const sortKey = ref('')
const sortDir = ref<1 | -1>(1)
watch([() => appStore.nodeSelectedGroup, () => debouncedSearchText.value.trim(), activeQuickControl], () => {
  sortKey.value = ''
  sortDir.value = 1
})

const nodeList = computed(() => {
  let filtered = groupNodeList.value
  if (debouncedSearchText.value.trim()) {
    filtered = filtered.filter(n => isNodeMatchSearch(n, debouncedSearchText.value))
  }
  const nodes = getQuickControlNodes(filtered, activeQuickControl.value)
  const key = sortKey.value
  const dir = sortDir.value
  if (!key)
    return nodes
  return [...nodes].sort((a, b) => {
    switch (key) {
      case 'status': return dir * ((a.online ? 1 : 0) - (b.online ? 1 : 0))
      case 'region': {
        const va = (a.region || '').toLowerCase()
        const vb = (b.region || '').toLowerCase()
        return dir * (va < vb ? -1 : va > vb ? 1 : 0)
      }
      case 'name': {
        const va = (a.name || '').toLowerCase()
        const vb = (b.name || '').toLowerCase()
        return dir * (va < vb ? -1 : va > vb ? 1 : 0)
      }
      case 'uptime': return dir * ((a.uptime ?? 0) - (b.uptime ?? 0))
      case 'os': {
        const va = (a.os || '').toLowerCase()
        const vb = (b.os || '').toLowerCase()
        return dir * (va < vb ? -1 : va > vb ? 1 : 0)
      }
      case 'cpu': return dir * ((a.cpu ?? 0) - (b.cpu ?? 0))
      case 'mem': return dir * ((a.ram ?? 0) / (a.mem_total || 1) - (b.ram ?? 0) / (b.mem_total || 1))
      case 'disk': return dir * ((a.disk ?? 0) / (a.disk_total || 1) - (b.disk ?? 0) / (b.disk_total || 1))
      case 'traffic':
      case 'rate':
        return dir * (getRealtimeTotalSpeed(a) - getRealtimeTotalSpeed(b))
      default: return 0
    }
  })
})

const isDenseNodeGrid = computed(() => appStore.nodeViewMode === 'card' && nodeList.value.length > denseNodeAppearThreshold)
const enableNodeCardTransition = computed(() => !appStore.disablePageAnimation && !isDenseNodeGrid.value)
const reduceDenseNodeEffects = computed(() => appStore.nodeViewMode === 'card' && nodeList.value.length > denseNodePingAnimationThreshold)
const deferNodeCards = computed(() => appStore.nodeViewMode === 'card' && nodeList.value.length > UI_CONFIG.virtualList.nodeThreshold)
function getDeferredNodeCardHeight(_nodeUuid: string): number {
  const size = appStore.nodeCardSize
  const legacyBaseHeight = { mini: 220, compact: 270, comfortable: 310, large: 350 }[size]
  // Include one recap line per timeline lane in the pre-mount estimate.
  // The mounted card sizes itself from the actual lane width and count.
  const mode = appStore.nodeCardPingDisplayMode
  if (mode !== 'classic') {
    const count = appStore.nodeCardMultiPingRuntimeConfig.config.global.threeNetworkEnabled ? 3 : 1
    const body = legacyBaseHeight - { mini: 28, compact: 44, comfortable: 48, large: 56 }[size]
    const [fixed, lane] = mode === 'timeline'
      ? ({ mini: [37, 76], compact: [44, 83], comfortable: [49, 90], large: [54, 101] } as const)[size]
      : ({ mini: [194, 33], compact: [228, 39], comfortable: [253, 45], large: [280, 49] } as const)[size]
    return body + fixed + count * lane
  }
  if (!usesNodeCardTaskCatalog.value)
    return legacyBaseHeight

  const runtime = appStore.nodeCardMultiPingRuntimeConfig
  const displayCount = runtime.config.global.threeNetworkEnabled ? 3 : 1
  const singleHeight = { mini: 244, compact: 290, comfortable: 334, large: 366 }[size]
  const extraRowHeight = { mini: 42, compact: 54, comfortable: 62, large: 62 }[size]
  return singleHeight + Math.max(0, displayCount - 1) * extraRowHeight
}

const quickControlCounts = computed<Record<HomeQuickControlKey, number>>(() => {
  let base = groupNodeList.value
  if (debouncedSearchText.value.trim())
    base = base.filter(n => isNodeMatchSearch(n, debouncedSearchText.value))

  const counts = {} as Record<HomeQuickControlKey, number>
  for (const key of quickControlKeys.value)
    counts[key] = getQuickControlCount(base, key)
  return counts
})

const emptyDescription = computed(() => {
  if (debouncedSearchText.value.trim())
    return '没有匹配的节点'
  if (activeQuickControl.value)
    return '当前快捷筛选下暂无节点'
  return '暂无节点'
})

function clearSearch() {
  searchText.value = ''
  debouncedSearchText.value = ''
}

async function toggleSearch() {
  searchOpen.value = !searchOpen.value
  if (!searchOpen.value) {
    clearSearch()
    return
  }
  await nextTick()
  searchBox.value?.querySelector('input')?.focus({ preventScroll: true })
}

const pingLabels = usePingCardLabels(() => appStore.lang)
const viewButtons = computed(() => [
  { mode: 'classic', label: '传统卡片视图', tip: '传统', icon: pingCardIcons.grid },
  { mode: 'timeline', label: pingLabels.value.trend, tip: pingLabels.value.trend, icon: pingCardIcons.timeline },
  { mode: 'events', label: '事件表', tip: '事件表', icon: pingCardIcons.events },
  { mode: 'list', label: '列表视图', tip: '列表', icon: pingCardIcons.table },
] as const)

const currentView = computed(() => appStore.nodeViewMode === 'list' ? 'list' : appStore.nodeCardPingDisplayMode)

function selectView(mode: typeof viewButtons.value[number]['mode']) {
  activeHomeTool.value = 'nodes'
  if (currentView.value === mode)
    return
  if (mode !== 'list')
    appStore.selectNodeCardPingMode(mode)
  setNodeViewMode(mode === 'list' ? 'list' : 'card')
}

function handleNodeClick(node: NodeData) {
  router.push({ name: 'instance-detail', params: { id: node.uuid } })
}

function openPingDialog(node: NodeData, taskId?: number) {
  pingDialog.value = { node, taskId }
}

function getNodeItemTransitionKey(node: NodeData): string {
  return `${appStore.nodeSelectedGroup}-${activeQuickControl.value ?? 'all'}-${node.uuid}`
}

function getNodeItemTransitionStyle(index: number): Record<string, string> {
  return {
    '--node-item-delay': `${Math.min(index, nodeItemStaggerLimit) * nodeItemStaggerMs}ms`,
  }
}

function setQuickControl(key: HomeQuickControlKey) {
  activeQuickControl.value = activeQuickControl.value === key ? null : key
  void recordVisitorEvent({
    event: 'filter_change',
    path: '/',
    route: 'home',
    target: activeQuickControl.value ?? 'all',
    detail: { active: Boolean(activeQuickControl.value), result_count: nodeList.value.length },
  })
}

function setNodeViewMode(mode: 'card' | 'list') {
  if (appStore.nodeViewMode === mode)
    return
  appStore.nodeViewMode = mode
  void recordVisitorEvent({
    event: 'view_mode_change',
    path: '/',
    route: 'home',
    target: mode,
  })
}

async function toggleHomeTool(key: Exclude<HomeToolKey, 'nodes'>) {
  if (!homeTools.value.some(tool => tool.key === key))
    return
  if (activeHomeTool.value === key) {
    activeHomeTool.value = 'nodes'
    return
  }

  const permission = key === 'nodeCompare' ? null : homeToolPermissionMap[key]
  if (permission) {
    const granted = await appStore.requireLoginPermission(permission, { force: true })
    if (!granted) {
      activeHomeTool.value = 'nodes'
      window.$message?.warning('登录状态已过期，请重新登录后使用高级工具。')
      return
    }
  }

  activeHomeTool.value = key
  void recordVisitorEvent({
    event: 'home_tool_open',
    path: '/',
    route: 'home',
    target: key,
  })
}

watch(homeTools, (tools) => {
  if (activeHomeTool.value !== 'nodes' && !tools.some(tool => tool.key === activeHomeTool.value))
    activeHomeTool.value = 'nodes'
}, { immediate: true })

watch(() => appStore.homeAdvancedToolsVisible, (visible) => {
  if (!visible)
    activeHomeTool.value = 'nodes'
})

watch(() => appStore.nodeSelectedGroup, (next, previous) => {
  if (next === previous)
    return
  void recordVisitorEvent({
    event: 'group_change',
    path: '/',
    route: 'home',
    target: next,
    detail: { visible_nodes: groupNodeList.value.length },
  })
})

watch(debouncedSearchText, (next, previous) => {
  const keyword = next.trim()
  if (keyword === previous.trim())
    return
  void recordVisitorEvent({
    event: keyword ? 'search' : 'search_clear',
    path: '/',
    route: 'home',
    detail: {
      keyword_length: keyword.length,
      result_count: nodeList.value.length,
    },
  })
})

const activeToolTitle = computed(() => {
  if (activeHomeTool.value === 'nodes')
    return ''
  return homeTools.value.find(tool => tool.key === activeHomeTool.value)?.description ?? ''
})

const nodeCardGridClass = computed(() => {
  const sizeClass: Record<typeof appStore.nodeCardSize, string> = {
    mini: 'gap-3 sm:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]',
    compact: 'gap-3 sm:grid-cols-[repeat(auto-fill,minmax(300px,1fr))]',
    comfortable: 'gap-4 sm:grid-cols-[repeat(auto-fill,minmax(360px,1fr))]',
    large: 'gap-5 sm:grid-cols-[repeat(auto-fill,minmax(420px,1fr))]',
  }
  return ['grid grid-cols-1', sizeClass[appStore.nodeCardSize]]
})
</script>

<template>
  <div class="home-view" :class="!appStore.disablePageAnimation && 'home-view--motion'">
    <template v-if="appStore.paletteOpen">
      <PalettePanel v-if="appStore.paletteAdminAllowed" />
      <PaletteReadOnlyPanel v-else />
    </template>
    <div v-if="appStore.paletteNotice" class="mx-4 my-3 rounded-xl bg-slate-100 p-3 text-sm text-slate-900 dark:bg-slate-800 dark:text-slate-100" role="status" data-testid="palette-notice">
      {{ appStore.paletteNotice }}
      <button type="button" class="ml-2 underline" @click="appStore.clearPaletteNotice">
        关闭提示
      </button>
    </div>
    <NodePingBindingManager v-if="isPingCenterView" />
    <template v-else>
      <div v-if="appStore.alertEnabled && appStore.alertContent" class="alert px-4">
        <Alert class="border-none bg-background/60 backdrop-blur-xs rounded-md">
          <AlertTitle v-if="appStore.alertTitle">
            {{ appStore.alertTitle }}
          </AlertTitle>
          <AlertDescription>
            <MarkdownRenderer :content="appStore.alertContent" />
          </AlertDescription>
        </Alert>
      </div>

      <NodeGeneralCards
        v-if="!appStore.hideGeneralCard"
        :nodes="groupNodeList"
        :globe-nodes="groupNodeList"
        :transition-key="appStore.nodeSelectedGroup"
      />

      <div class="node-info p-4 pt-0 flex flex-col gap-4 relative z-1 pointer-events-none" :class="!!appStore.hideGeneralCard && 'pt-4'">
        <div class="nodes min-w-0">
          <Tabs v-model="appStore.nodeSelectedGroup" class="w-full flex-col gap-4">
            <div class="network-toolbar flex gap-2">
              <div class="home-controls-scroll min-w-0 overflow-x-auto overscroll-x-contain rounded-sm pointer-events-auto touch-pan-x">
                <div class="flex w-max gap-2">
                  <TabsList class="w-max h-8 bg-background/50 backdrop-blur-xl rounded-md pointer-events-auto">
                    <TabsTrigger
                      v-for="g in groups" :key="g.name" :value="g.name"
                      class="h-6.5 flex-none shrink-0 text-xs border-none data-[state=active]:text-selection shadow-none rounded-sm"
                    >
                      {{ g.tab }}
                    </TabsTrigger>
                  </TabsList>

                  <div
                    v-if="showQuickControls && activeHomeTool === 'nodes'"
                    class="flex h-8 w-max items-center gap-1 rounded-md bg-background/50 px-1 backdrop-blur-xl pointer-events-auto"
                  >
                    <button
                      v-for="control in quickControls" :key="control.key"
                      type="button"
                      class="inline-flex h-6.5 flex-none shrink-0 items-center gap-1 rounded-sm px-2 text-xs text-muted-foreground transition-colors hover:text-foreground"
                      :class="activeQuickControl === control.key ? 'bg-background text-selection shadow-sm' : ''"
                      :aria-pressed="activeQuickControl === control.key"
                      :aria-label="`切换到${control.label}节点，${quickControlCounts[control.key] ?? 0} 台`"
                      @click="setQuickControl(control.key)"
                    >
                      <Icon :icon="control.icon" :width="12" :height="12" />
                      <span>{{ control.label }}</span>
                      <span class="rounded-full bg-slate-500/10 px-1 text-[10px] tabular-nums text-foreground/65">
                        {{ quickControlCounts[control.key] ?? 0 }}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
              <div class="search network-tools flex min-w-0 gap-2 items-center pointer-events-auto max-w-full">
                <VisitorNetwork />
                <div v-if="homeTools.length && appStore.homeAdvancedToolsVisible" class="network-advanced flex h-8 max-w-full items-center gap-1 overflow-x-auto rounded-md bg-background/50 p-0.5 backdrop-blur-xs">
                  <Button
                    v-for="tool in homeTools" :key="tool.key"
                    variant="ghost" size="icon"
                    class="size-7 rounded-sm text-muted-foreground shadow-none hover:bg-background/60"
                    :class="[activeHomeTool === tool.key ? '!text-selection !bg-background' : '']"
                    :aria-label="`${tool.label}：${tool.description}`"
                    :aria-pressed="activeHomeTool === tool.key"
                    :title="tool.description"
                    @click="toggleHomeTool(tool.key)"
                  >
                    <Icon :icon="tool.icon" :width="14" :height="14" />
                  </Button>
                </div>

                <div class="flex max-w-full flex-wrap items-center justify-end gap-2" role="group" aria-label="节点视图与搜索">
                  <TooltipProvider :delay-duration="200">
                    <Tooltip v-for="button in viewButtons" :key="button.mode">
                      <TooltipTrigger as-child>
                        <Button
                          type="button" variant="outline" size="icon"
                          class="w-8 h-8 border-none bg-background/50 backdrop-blur-xs shadow-none hover:bg-background/60 rounded-md"
                          :class="currentView === button.mode ? '!text-selection !bg-background' : ''"
                          :aria-label="button.label" :aria-pressed="currentView === button.mode"
                          @click="selectView(button.mode)"
                        >
                          <Icon :icon="button.icon" :width="16" :height="16" aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" :side-offset="6" :collision-padding="8">
                        {{ button.tip }}
                      </TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger as-child>
                        <Button
                          type="button" variant="outline" size="icon"
                          class="w-8 h-8 border-none bg-background/50 backdrop-blur-xs shadow-none hover:bg-background/60 rounded-md"
                          aria-label="搜索" aria-controls="node-search" :aria-expanded="searchOpen"
                          @click="toggleSearch"
                        >
                          <Icon :icon="pingCardIcons.search" :width="14" :height="14" aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" :side-offset="6" :collision-padding="8">
                        搜索
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
              </div>
            </div>
            <div v-show="searchOpen" id="node-search" ref="searchBox" class="relative w-full sm:w-60 self-end pointer-events-auto">
              <Input
                v-model="searchText" placeholder="搜索名称、地区、IP、CPU"
                aria-label="搜索节点"
                class="w-full pr-7 border-none shadow-none h-8 bg-background/50 backdrop-blur-xs rounded-md hover:!bg-background/60 focus:!bg-background/80 focus:!ring-slate-500/10"
                @keydown.esc.prevent="toggleSearch"
              />
              <button
                v-if="searchText"
                type="button"
                class="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="清空搜索"
                @click="clearSearch"
              >
                <Icon :icon="pingCardIcons.close" :width="14" :height="14" />
              </button>
            </div>
            <TabsContent v-for="g in groups" :key="g.name" :value="g.name" class="pointer-events-auto">
              <div v-if="activeHomeTool !== 'nodes'" class="mb-4 rounded-lg bg-background/50 px-3 py-2 text-sm text-muted-foreground">
                {{ activeToolTitle }} · 当前分组：{{ g.tab }}（{{ groupNodeList.length }} 台）
              </div>
              <NodeTopologyPanel v-if="activeHomeTool === 'topology'" :nodes="groupNodeList" />
              <NodeComparePanel v-else-if="activeHomeTool === 'nodeCompare'" :nodes="groupNodeList" />
              <ProviderValuePanel v-else-if="activeHomeTool === 'providerValue'" :nodes="groupNodeList" />
              <HealthSummaryPanel v-else-if="activeHomeTool === 'healthSummary'" :nodes="groupNodeList" />
              <SnapshotExportPanel v-else-if="activeHomeTool === 'snapshotExport'" :nodes="groupNodeList" />
              <AuditLogPanel v-else-if="activeHomeTool === 'auditLog'" />
              <TransitionGroup
                v-else-if="nodeList.length !== 0 && appStore.nodeViewMode === 'card'"
                :appear="enableNodeCardTransition"
                :css="enableNodeCardTransition"
                name="node-card-switch"
                tag="div"
                :class="nodeCardGridClass"
              >
                <div
                  v-for="(node, index) in nodeList"
                  :key="`${getNodeItemTransitionKey(node)}:${deferNodeCards ? 'deferred' : 'full'}`"
                  class="min-w-0"
                  :style="getNodeItemTransitionStyle(index)"
                >
                  <DeferredRender
                    :enabled="deferNodeCards"
                    :idle-delay="800 + index * 70"
                    :min-height="getDeferredNodeCardHeight(node.uuid)"
                  >
                    <NodeCard
                      :node="node"
                      :reduce-motion="reduceDenseNodeEffects"
                      :ping-enabled="isViewActive"
                      @click="handleNodeClick(node)"
                      @ping-click="openPingDialog(node, $event)"
                    />
                  </DeferredRender>
                </div>
              </TransitionGroup>
              <NodeList
                v-else-if="nodeList.length !== 0 && appStore.nodeViewMode === 'list'"
                v-model:sort-key="sortKey"
                v-model:sort-dir="sortDir"
                :nodes="nodeList"
                :transition-key="appStore.nodeSelectedGroup"
                :ping-enabled="isViewActive"
                @click="handleNodeClick"
                @ping-click="openPingDialog"
              />
              <div v-else class="text-muted-foreground text-center py-8">
                <Empty :description="emptyDescription" />
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </div>
      <PingMonitorDialog
        v-if="pingDialog"
        :open="Boolean(pingDialog)"
        :uuid="pingDialog.node.uuid"
        :node-name="pingDialog.node.name"
        :initial-task-id="pingDialog.taskId"
        @update:open="!$event && (pingDialog = null)"
      />
    </template>
  </div>
</template>

<style scoped>
.home-view--motion {
  animation: home-view-enter 300ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes home-view-enter {
  from {
    opacity: 0;
    transform: translateY(8px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.home-controls-scroll {
  scrollbar-width: none;
}

.home-controls-scroll::-webkit-scrollbar {
  display: none;
}

/* Flex line breaking uses the actual tab/filter and tool widths. The
   visitor and view controls travel as a single unit to the second line. */
.network-toolbar {
  container: node-toolbar / inline-size;
  flex-wrap: wrap;
  align-items: center;
}
.network-toolbar .home-controls-scroll {
  flex: none;
  max-width: 100%;
}
.network-tools {
  flex: 1 0 max-content;
  flex-wrap: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
}
.network-tools > [role='group'] {
  flex: none;
  flex-wrap: nowrap;
  max-width: none;
}
.network-tools > div:not([role='group'], .visitor-slot) {
  min-width: 2rem;
}
@container node-toolbar (width < 40rem) {
  .network-tools {
    flex-basis: 100%;
    display: grid;
    grid-template-columns: minmax(0, 1fr) max-content;
    column-gap: 8px;
  }
  .network-tools > [role='group'] {
    grid-area: 1 / 2;
    gap: 8px;
  }
  .network-tools > [role='group'] > :deep(button) {
    flex: none;
    width: 32px;
    height: 32px;
  }
  .network-advanced {
    grid-column: 1 / -1;
    grid-row: 2;
    justify-self: end;
  }
}
@container node-toolbar (width <= 385px) {
  .network-tools > [role='group'] {
    gap: 4px;
  }
}

@supports not (container-type: inline-size) {
  @media (max-width: 639px) {
    .network-tools {
      flex-basis: 100%;
    }
    .network-tools > [role='group'] {
      gap: 4px;
    }
  }
}

.node-card-switch-enter-active,
.node-card-switch-leave-active {
  transition:
    opacity 180ms ease,
    transform 220ms cubic-bezier(0.22, 1, 0.36, 1),
    filter 180ms ease;
}

.node-card-switch-enter-active {
  transition-delay: var(--node-item-delay, 0ms);
}

.node-card-switch-move {
  transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.node-card-switch-enter-from {
  opacity: 0;
  transform: translateY(10px) scale(0.985);
  filter: blur(3px);
}

.node-card-switch-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.99);
  filter: blur(2px);
}

@media (prefers-reduced-motion: reduce) {
  .home-view--motion {
    animation: none;
  }

  .node-card-switch-enter-active,
  .node-card-switch-leave-active,
  .node-card-switch-move {
    transition: none;
    transition-delay: 0ms;
  }

  .node-card-switch-enter-from,
  .node-card-switch-leave-to {
    opacity: 1;
    transform: none;
    filter: none;
  }
}
</style>
