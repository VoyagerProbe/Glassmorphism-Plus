import { RequestManager } from '@/services/request.service'

export type AddressFamily = 'IPv4' | 'IPv6'
interface Address { ip: string, family: AddressFamily }
export interface VisitorExit extends Address {
  source: 'IP.SB' | 'ipify'
}

export const scoringSource = 'ipnet.coffee'
const geoSources = ['ipwho.is', 'ipapi.co', 'IP.SB'] as const
type Provider = (typeof geoSources)[number] | typeof scoringSource

export interface NetworkInfo {
  ip: string
  source: Provider
  city: string
  region: string
  country: string
  org: string
  asn: string
  networkType: string
}

type Failure = 'limited' | 'field' | 'format' | 'mismatch' | 'network' | 'timeout' | 'service' | 'no-address'
export type Rating
  = | { state: 'ok' | 'partial', value: number, profile: NetworkInfo }
    | { state: Failure | 'waiting' | 'loading', profile?: NetworkInfo }

type JsonRecord = Record<string, unknown>

function isRecord(data: unknown): data is JsonRecord {
  return typeof data === 'object' && data !== null && !Array.isArray(data)
}

function text(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim())
      return value.trim().slice(0, 150)
  }
  return ''
}

const ipv4 = /^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/
const ipv6Chars = /^[\da-f:.]+$/i
const mappedV4 = /^::ffff:([\da-f]{1,4}):([\da-f]{1,4})$/
const asnPattern = /^(?:AS)?(\d{1,10})$/i

function parseAddress(value: unknown): Address | null {
  const ip = text(value)
  if (!ip || ip.length > 45)
    return null
  if (ipv4.test(ip))
    return ip.split('.').every(part => Number(part) < 256) ? { ip, family: 'IPv4' } : null
  if (!ip.includes(':') || !ipv6Chars.test(ip))
    return null
  try {
    // The URL parser canonicalizes an IPv6 literal locally; this URL is never fetched.
    const canonical = new URL(`https://[${ip}]/`).hostname.slice(1, -1)
    const mapped = mappedV4.exec(canonical)
    if (mapped) {
      const words = mapped.slice(1).map(part => Number.parseInt(part, 16))
      return { ip: words.flatMap(word => [word >> 8, word & 255]).join('.'), family: 'IPv4' }
    }
    return { ip: canonical, family: 'IPv6' }
  }
  catch {
    return null
  }
}

// Only the browser's own validated exit may be sent for scoring.
// Reject special-use ranges, including IPv4 literals mapped into IPv6.
function publicAddress(value: unknown): Address | null {
  const address = parseAddress(value)
  if (!address)
    return null
  if (address.family === 'IPv4') {
    const [a = 0, b = 0, c = 0] = address.ip.split('.').map(Number)
    if (a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 100 && b >= 64 && b <= 127)
      || (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99)))
      || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100)))
      || (a === 203 && b === 0 && c === 113)) {
      return null
    }
  }
  else {
    const [first = 0, next = 0] = address.ip.split(':').map(part => Number.parseInt(part || '0', 16))
    if (first < 0x2000 || first >= 0x4000 || first === 0x2002
      || (first === 0x2001 && (next < 0x200 || next === 0xDB8))
      || (first === 0x3FFF && next < 0x1000)) {
      return null
    }
  }
  return address
}

const familyUrls = {
  IPv4: { main: 'https://api-ipv4.ip.sb/ip', backup: 'https://api.ipify.org?format=json' },
  IPv6: { main: 'https://api-ipv6.ip.sb/ip', backup: 'https://api6.ipify.org?format=json' },
}

function displayAsn(value: unknown) {
  const digits = asnPattern.exec(String(value ?? '').trim())?.[1]
  const n = Number(digits)
  return n > 0 && n <= 4294967295 ? `AS${n}` : ''
}

function readNetwork(data: JsonRecord, ip: string, source: Provider): NetworkInfo {
  const coffee = source === scoringSource
  const location = coffee && isRecord(data.location) ? data.location : data
  const connection = coffee ? data.network : data.connection
  const network = isRecord(connection) ? connection : {}
  const operator = coffee && isRecord(data.registry) && isRecord(data.registry.operator) ? data.registry.operator : {}
  return {
    ip,
    source,
    country: text(location.country_name, location.country),
    region: text(location.region),
    city: text(location.city),
    org: text(network.isp, data.isp, network.org, data.org, data.asn_organization, data.organization, operator.name),
    asn: displayAsn(network.asn) || displayAsn(data.asn) || displayAsn(operator.asn),
    networkType: coffee ? text(data.type) : text(network.network_type, data.network_type),
  }
}

// Keep a location together; a country and city from separate providers can disagree.
// Attribute a source only when it fills a visible field of this exact exit.
export function mergeNetwork(ip: string, networks: readonly NetworkInfo[], fallback?: NetworkInfo) {
  const info = { ip, country: '', city: '', region: '', org: '', asn: '', networkType: '' }
  const sources = new Set<Provider>()
  for (const network of [...networks, fallback]) {
    if (!network || network.ip !== ip)
      continue
    if (!(info.country || info.city || info.region) && (network.country || network.city || network.region)) {
      info.country = network.country
      info.city = network.city
      info.region = network.region
      sources.add(network.source)
    }
    for (const key of ['org', 'asn', 'networkType'] as const) {
      if (!info[key] && network[key]) {
        info[key] = network[key]
        sources.add(network.source)
      }
    }
  }
  const location = [...new Set([info.country, info.city || info.region].filter(Boolean))].join(' · ')
  return { ...info, location, sources: [...sources] }
}

function get(url: string, signal: AbortSignal) {
  return fetch(url, {
    method: 'GET',
    signal,
    mode: 'cors',
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
  })
}

// Host-only deadlines survive refreshes; no address or response is persisted.
const retryAfter = new Map<string, number>()
const retrySeconds = /^\d+$/

class LookupError extends Error {
  constructor(readonly state: Failure) {
    super(state)
  }
}

export function createVisitorRequests(supplement = true) {
  const requests = new RequestManager()
  const verified = new Set<string>()
  let closed = false

  async function request(url: string, signal: AbortSignal) {
    const host = new URL(url).hostname
    if (closed || signal.aborted)
      throw new LookupError('network')
    if (Date.now() < (retryAfter.get(host) ?? 0))
      throw new LookupError('limited')
    const response = await get(url, signal)
    if (response.status === 429 && !signal.aborted && !closed) {
      const header = response.headers.get('Retry-After')?.trim() ?? ''
      const now = Date.now()
      const until = retrySeconds.test(header) ? now + Number(header) * 1000 : Date.parse(header)
      retryAfter.set(host, Math.max(now + 60000, Number.isFinite(until) ? until : 0))
      throw new LookupError('limited')
    }
    if (!response.ok)
      throw new LookupError('service')
    return response
  }

  function resolveFamily(family: AddressFamily): Promise<VisitorExit | null> {
    const urls = familyUrls[family]
    const key = `visitor:${family}:`
    return new Promise((resolve) => {
      let done = false
      let startedBackup = false
      let failed = 0
      const hedge = supplement ? setTimeout(startBackup, 600) : undefined
      const limit = setTimeout(finish, 3200, null)

      function finish(exit: VisitorExit | null) {
        if (done)
          return
        done = true
        clearTimeout(hedge)
        clearTimeout(limit)
        requests.abort(`${key}main`)
        requests.abort(`${key}backup`)
        if (exit && !closed)
          verified.add(exit.ip)
        resolve(closed ? null : exit)
      }

      function startBackup() {
        if (!done && !closed && !startedBackup) {
          startedBackup = true
          void attempt('backup')
        }
      }

      async function attempt(kind: keyof typeof urls) {
        try {
          const exit = await requests.run(key + kind, async (signal) => {
            const response = await request(urls[kind], signal)
            const data = kind === 'main' ? { ip: await response.text() } : await response.json()
            // Address services cannot supply attribution or a score.
            const address = isRecord(data) ? publicAddress(data.ip) : null
            return address && { ...address, source: kind === 'main' ? 'IP.SB' as const : 'ipify' as const }
          }, { timeout: 3200, retryAttempts: 0 })
          if (exit?.family === family) {
            finish(exit)
            return
          }
        }
        catch {
          // A failed family must not cancel or delay the other family.
        }
        failed++
        if (closed || !supplement || failed === 2)
          finish(null)
        else
          startBackup()
      }

      void attempt('main')
    })
  }

  function lookup(exit: VisitorExit, source: Provider) {
    if (closed || !verified.has(exit.ip) || publicAddress(exit.ip)?.family !== exit.family)
      throw new LookupError('no-address')
    const urls = {
      'ipwho.is': `https://ipwho.is/${exit.ip}`,
      'ipapi.co': `https://ipapi.co/${exit.ip}/json/`,
      'IP.SB': `https://api.ip.sb/geoip/${exit.ip}`,
      [scoringSource]: `https://ipnet.coffee/api/v1/ip/${exit.ip}`,
    }
    return requests.run(`visitor:${source}:${exit.family}`, async (signal) => {
      const response = await request(urls[source], signal)
      const data: unknown = await response.json()
      if (!isRecord(data) || data.success === false || data.error)
        throw new LookupError('service')
      if (publicAddress(data.ip)?.ip !== exit.ip)
        throw new LookupError('mismatch')
      return { data, profile: readNetwork(data, exit.ip, source) }
    }, { timeout: source === scoringSource ? 12000 : 2600, retryAttempts: 0 })
  }

  async function score(exit: VisitorExit): Promise<Rating> {
    try {
      const { data, profile } = await lookup(exit, scoringSource)
      const value = data.score
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100)
        return { state: 'field', profile }
      const partial = data.degraded === true || data.data_complete === false
        || (Array.isArray(data.missing) && data.missing.length > 0)
      return { state: partial ? 'partial' : 'ok', value, profile }
    }
    catch (error) {
      if (error instanceof LookupError)
        return { state: error.state }
      if (error instanceof SyntaxError)
        return { state: 'format' }
      return { state: error instanceof Error && error.name === 'AbortError' ? 'timeout' : 'network' }
    }
  }

  async function locate(exit: VisitorExit, complete: () => boolean, add: (profile: NetworkInfo) => void) {
    for (const source of geoSources) {
      if (closed || complete())
        break
      try {
        const { profile } = await lookup(exit, source)
        if (!closed)
          add(profile)
      }
      catch {
        // Failure of one provider neither clears prior fields nor cancels scoring.
      }
    }
  }

  function close() {
    closed = true
    verified.clear()
    requests.abortAll()
  }

  return { resolveFamily, score, locate, close }
}
