import type { AddressFamily, NetworkInfo, Rating, VisitorExit } from '@/services/visitor-network.service'
import { createSharedComposable, useEventListener } from '@vueuse/core'
import { computed, onActivated, onDeactivated, onMounted, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { createVisitorRequests, mergeNetwork, scoringSource } from '@/services/visitor-network.service'
import { useAppStore } from '@/stores/app'

export function createVisitorSession(supplement = true) {
  const exits = shallowRef<Partial<Record<AddressFamily, VisitorExit>>>({})
  const busy = ref({ IPv4: true, IPv6: true })
  const primary = computed(() => exits.value.IPv4 ?? exits.value.IPv6)
  const rating = shallowRef<Rating>({ state: 'waiting' })
  const networks = shallowRef<NetworkInfo[]>([])
  const profile = computed(() => mergeNetwork(primary.value?.ip ?? '', networks.value, rating.value.profile))
  const providers = computed(() => {
    const names = new Set<string>()
    if (exits.value.IPv4)
      names.add(exits.value.IPv4.source)
    if (exits.value.IPv6)
      names.add(exits.value.IPv6.source)
    for (const name of profile.value.sources)
      names.add(name)
    if ('value' in rating.value)
      names.add(scoringSource)
    return [...names]
  })
  const legacy = computed(() => primary.value ? profile.value : null)
  const locating = computed(() => !primary.value && (busy.value.IPv4 || busy.value.IPv6))
  let active: ReturnType<typeof createVisitorRequests> | undefined
  let expires = 0

  function clear() {
    active?.close()
    active = undefined
    expires = 0
    rating.value = { state: 'waiting' }
    networks.value = []
    exits.value = {}
    busy.value = { IPv4: true, IPv6: true }
  }

  async function refresh(force = false) {
    if (!force && (active || Date.now() < expires))
      return
    clear()
    const batch = createVisitorRequests(supplement)
    active = batch

    async function resolve(family: AddressFamily) {
      const exit = await batch.resolveFamily(family)
      if (batch !== active)
        return
      if (exit)
        exits.value = { ...exits.value, [family]: exit }
      busy.value[family] = false
    }

    // Publish either exit immediately. Only select IPv6 for lookup once IPv4
    // has definitively failed, so one refresh always scores at most one IP.
    const v4 = resolve('IPv4')
    const v6 = resolve('IPv6')
    await v4
    if (batch !== active)
      return
    if (!exits.value.IPv4)
      await v6
    if (batch !== active)
      return
    const exit = primary.value
    const current = () => batch === active && primary.value?.ip === exit?.ip
    const complete = () => Boolean(profile.value.location && profile.value.org && profile.value.asn)
    if (exit) {
      rating.value = { state: 'loading' }
      const geo = batch.locate(exit, complete, (info) => {
        if (current())
          networks.value = [...networks.value, info]
      })
      const score = batch.score(exit).then((result) => {
        if (current())
          rating.value = result
      })
      await Promise.all([geo, score, v6])
    }
    else {
      rating.value = { state: 'no-address' }
    }
    if (!current())
      return
    active = undefined
    expires = Date.now() + (complete() && 'value' in rating.value ? 180000 : 15000)
  }

  function setSupplement(enabled: boolean) {
    if (supplement === enabled)
      return
    clear()
    supplement = enabled
  }

  return { exits, busy, primary, profile, providers, rating, refresh, clear, legacy, locating, setSupplement }
}

const useVisitorNetwork = createSharedComposable(() => {
  const app = useAppStore()
  const supplement = computed(() => app.visitorAddressSupplement && new URLSearchParams(window.location.search).get('supplement') !== 'false')
  const session = createVisitorSession(supplement.value)
  let owners = 0

  function attach() {
    if (++owners === 1)
      void session.refresh()
  }
  function detach() {
    if (--owners === 0)
      session.clear()
  }
  function recheck() {
    if (owners && !document.hidden)
      void session.refresh()
  }

  watch(supplement, (enabled) => {
    session.setSupplement(enabled)
    recheck()
  }, { flush: 'sync' })
  useEventListener(window, 'pagehide', session.clear)
  useEventListener(window, 'pageshow', recheck)
  useEventListener(window, 'online', recheck)
  useEventListener(document, 'visibilitychange', recheck)
  onScopeDispose(session.clear)

  return { ...session, supplement, attach, detach }
})

export function useHomeVisitorNetwork() {
  const network = useVisitorNetwork()
  let active = false
  function resume() {
    if (!active) {
      active = true
      network.attach()
    }
  }
  function suspend() {
    if (active) {
      active = false
      network.detach()
    }
  }

  onMounted(resume)
  onActivated(resume)
  onDeactivated(suspend)
  onScopeDispose(suspend)
  return network
}
