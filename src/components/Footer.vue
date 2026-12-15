<script setup lang="ts">
import type { VersionInfo } from '@/utils/api'
import { computed, onMounted, ref } from 'vue'
import { DataTooltip } from '@/components/ui/data-tooltip'
import VersionNotes from '@/components/VersionNotes.vue'
import { usePingCardLabels } from '@/composables/useNodeCardPingMode'
import { useAppStore } from '@/stores/app'
import { getSharedApi } from '@/utils/api'

const api = getSharedApi()
const store = useAppStore()
const labels = usePingCardLabels(() => store.lang)
const trigger = ref<HTMLButtonElement>()
const open = ref(false)

const buildVersion = __BUILD_VERSION__
const themeMaintainer = 'VoyagerProbe'
const themeRepository = 'https://github.com/VoyagerProbe/Glassmorphism-Plus'

const serverVersion = ref<VersionInfo | null>(null)

onMounted(async () => {
  try {
    serverVersion.value = await api.getVersion()
  }
  catch {
    // 静默失败
  }
})

const formattedServerVersion = computed(() => serverVersion.value?.version ?? '')
const themeBuildDetails = `v${buildVersion} · ${themeMaintainer}`
</script>

<template>
  <footer class="@container w-full max-w-[1280px] mx-auto p-4">
    <div class="flex w-full flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <div class="flex gap-1 items-center">
        Powered by
        <DataTooltip
          as="span"
          placement="top"
          :content="formattedServerVersion"
        >
          <a
            href="https://github.com/komari-monitor/komari" target="_blank" rel="noopener noreferrer"
            class="transition-opacity hover:opacity-80"
          >
            <span class="font-medium text-foreground">Komari Monitor</span>
          </a>
        </DataTooltip>
      </div>
      <div class="ms-auto flex min-w-0 flex-col items-end text-right leading-4">
        <div class="flex gap-1 items-center">
          Theme by
          <a
            :href="themeRepository" target="_blank" rel="noopener noreferrer"
            class="font-medium text-foreground transition-opacity hover:opacity-80"
          >
            Glassmorphism Plus
          </a>
        </div>
        <div class="flex flex-wrap gap-1 items-center justify-end text-[11px] text-muted-foreground">
          <DataTooltip as="span" placement="top" :content="themeBuildDetails">
            <span>v{{ buildVersion }} · {{ themeMaintainer }}</span>
          </DataTooltip>
          <span aria-hidden="true">·</span>
          <button
            ref="trigger" type="button" data-notes-trigger aria-haspopup="dialog" :aria-expanded="open"
            class="rounded-sm hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            @click="open = true"
          >
            {{ labels.notes }}
          </button>
        </div>
      </div>
    </div>
    <VersionNotes v-model:open="open" :title="labels.notes" :trigger="trigger" />
  </footer>
</template>
