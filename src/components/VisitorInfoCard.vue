<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useAppStore } from '@/stores/app'
import { getApiAssetUrl } from '@/utils/api'

const appStore = useAppStore()

interface VisitorGeoData {
  ip: string
  isp: string
  location: string
  countryCode: string
}

interface VisitorClientData {
  device: string
  browser: string
}

interface VisitorInfoRow {
  value: string
  icon: string
  expandOnly?: boolean
}

const ANDROID_REGEX = /android/i
const MOBILE_REGEX = /mobile/i
const IPHONE_OR_IPOD_REGEX = /iphone|ipod/i
const IPAD_REGEX = /ipad/i
const TABLET_REGEX = /tablet/i
const EDGE_VERSION_REGEX = /(?:Edg|EdgA|EdgiOS)\/(\d+)/i
const OPERA_VERSION_REGEX = /(?:OPR|OPiOS)\/(\d+)/i
const CHROME_VERSION_REGEX = /(?:Chrome|CriOS)\/(\d+)/i
const EDGE_OR_OPERA_REGEX = /Edg|OPR|OPiOS/i
const FIREFOX_VERSION_REGEX = /(?:Firefox|FxiOS)\/(\d+)/i
const SAFARI_REGEX = /Safari/i
const CHROME_OR_IOS_THIRD_PARTY_REGEX = /Chrome|CriOS|FxiOS|EdgiOS|OPiOS/i
const ISO_COUNTRY_CODE_REGEX = /^[A-Z]{2}$/i
const IPV4_SEGMENT_REGEX = /^\d+$/
const IPV6_SEGMENT_REGEX = /^[\dA-F]{1,4}$/i
const IPV6_DOUBLE_COLON = '::'
const VISITOR_GEO_CACHE_KEY = 'emerald:visitor-geo'
const VISITOR_GEO_CACHE_TTL_MS = 30 * 60_000

const cardRef = ref<HTMLElement | null>(null)
const loading = ref(true)
const device = ref('检测中')
const browser = ref('检测中')
const ip = ref('获取中')
const isp = ref('获取中')
const location = ref('正在定位访客来源')
const countryCode = ref('')
const visitTime = ref(formatVisitTime(new Date()))
const flagVisible = ref(true)
const expand = ref(false)

const subtitle = computed(() => loading.value
  ? '检测中'
  : location.value || '网络访客')
const flagSrc = computed(() => countryCode.value
  ? getApiAssetUrl(`flags/${countryCode.value.toLowerCase()}.svg`)
  : '')
const displayIp = computed(() => expand.value
  ? ip.value
  : maskIpForCollapsedState(ip.value))

const visitorRows = computed<VisitorInfoRow[]>(() => [
  {
    value: subtitle.value,
    icon: 'tabler:world-pin',
  },
  {
    value: device.value,
    icon: 'tabler:device-desktop',
    expandOnly: true,
  },
  {
    value: displayIp.value,
    icon: 'tabler:brand-socket-io',
  },
  {
    value: browser.value,
    icon: 'tabler:browser',
  },
  {
    value: isp.value,
    icon: 'tabler:building-skyscraper',
    expandOnly: true,
  },
  {
    value: visitTime.value,
    icon: 'tabler:clock-hour-4',
    expandOnly: true,
  },
])
const visibleRows = computed(() => visitorRows.value.filter(item => expand.value || !item.expandOnly))

function getItemTransitionStyle(index: number): Record<string, string> {
  return {
    '--visitor-pill-delay': `${index * 28}ms`,
  }
}

function formatVisitTime(date: Date): string {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

function maskIpForCollapsedState(value: string): string {
  return maskIpv4Address(value) ?? maskIpv6Address(value) ?? value
}

function maskIpv4Address(value: string): string | null {
  const segments = value.split('.')
  if (segments.length !== 4 || segments.some(segment => !IPV4_SEGMENT_REGEX.test(segment))) {
    return null
  }

  const [first, second, third, fourth] = segments as [string, string, string, string]

  return [
    first,
    second,
    '*'.repeat(third.length),
    fourth,
  ].join('.')
}

function maskIpv6Address(value: string): string | null {
  const percentIndex = value.indexOf('%')
  const address = percentIndex >= 0
    ? value.slice(0, percentIndex)
    : value
  const scope = percentIndex >= 0
    ? value.slice(percentIndex + 1)
    : ''
  if (!address.includes(':') || address.includes(':::')) {
    return null
  }

  const doubleColonCount = address.split(IPV6_DOUBLE_COLON).length - 1
  if (doubleColonCount > 1) {
    return null
  }

  const segments = address.split(':')
  if (segments.some((segment, index) => !isValidIpv6Segment(segment, index, segments))) {
    return null
  }

  let maskedAddress = address
  if (address.includes('::')) {
    const [prefix = ''] = address.split('::')
    const visibleSegments = prefix
      ? prefix.split(':').filter(Boolean).slice(0, 4)
      : []
    maskedAddress = visibleSegments.length > 0
      ? `${visibleSegments.join(':')}::*`
      : '::*'
  }
  else if (segments.length > 4) {
    maskedAddress = `${segments.slice(0, 4).join(':')}:*`
  }

  return scope
    ? `${maskedAddress}%${scope}`
    : maskedAddress
}

function isValidIpv6Segment(segment: string, index: number, segments: string[]): boolean {
  if (!segment) {
    return true
  }
  if (segment.includes('.')) {
    return index === segments.length - 1 && maskIpv4Address(segment) !== null
  }
  return IPV6_SEGMENT_REGEX.test(segment)
}

function normalizeCountryCode(value: string | undefined): string {
  const code = value?.trim().toUpperCase() ?? ''
  return ISO_COUNTRY_CODE_REGEX.test(code)
    ? code
    : ''
}

function detectClient(): VisitorClientData {
  const ua = navigator.userAgent
  const isIpadDesktopUa = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1

  let detectedDevice = '桌面设备'
  if (IPAD_REGEX.test(ua) || isIpadDesktopUa)
    detectedDevice = 'iPad'
  else if (IPHONE_OR_IPOD_REGEX.test(ua))
    detectedDevice = 'iPhone'
  else if (TABLET_REGEX.test(ua) || (ANDROID_REGEX.test(ua) && !MOBILE_REGEX.test(ua)))
    detectedDevice = '平板电脑'
  else if (ANDROID_REGEX.test(ua))
    detectedDevice = 'Android 手机'

  let detectedBrowser = '未知浏览器'
  const edgeMatch = ua.match(EDGE_VERSION_REGEX)
  const operaMatch = ua.match(OPERA_VERSION_REGEX)
  const chromeMatch = ua.match(CHROME_VERSION_REGEX)
  const firefoxMatch = ua.match(FIREFOX_VERSION_REGEX)

  if (edgeMatch) {
    detectedBrowser = 'Edge'
  }
  else if (operaMatch) {
    detectedBrowser = 'Opera'
  }
  else if (chromeMatch && !EDGE_OR_OPERA_REGEX.test(ua)) {
    detectedBrowser = 'Chrome'
  }
  else if (firefoxMatch) {
    detectedBrowser = 'Firefox'
  }
  else if (SAFARI_REGEX.test(ua) && !CHROME_OR_IOS_THIRD_PARTY_REGEX.test(ua)) {
    detectedBrowser = 'Safari'
  }

  return {
    device: detectedDevice,
    browser: detectedBrowser,
  }
}

async function fetchJson<T>(url: string, timeoutMs: number, parentSignal: AbortSignal): Promise<T> {
  const controller = new AbortController()
  const onParentAbort = () => controller.abort()
  if (parentSignal.aborted)
    controller.abort()
  else
    parentSignal.addEventListener('abort', onParentAbort, { once: true })
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) {
      throw new Error(`Request failed: ${response.status}`)
    }
    return await response.json() as T
  }
  finally {
    window.clearTimeout(timeoutId)
    parentSignal.removeEventListener('abort', onParentAbort)
  }
}

async function fetchVisitorGeo(signal: AbortSignal): Promise<VisitorGeoData | null> {
  const loaders = [
    async (runSignal: AbortSignal): Promise<VisitorGeoData> => {
      const data = await fetchJson<{
        ip?: string
        isp?: string
        organization?: string
        asn_organization?: string
        country?: string
        country_code?: string
        region?: string
        city?: string
      }>('https://api.ip.sb/geoip', 3500, runSignal)

      if (!data.ip) {
        throw new Error('ip.sb unavailable')
      }

      return {
        ip: data.ip,
        isp: data.isp || data.organization || data.asn_organization || '未知运营商',
        location: [data.country, data.city || data.region].filter(Boolean).join(' · ') || '未知位置',
        countryCode: normalizeCountryCode(data.country_code),
      }
    },
    async (runSignal: AbortSignal): Promise<VisitorGeoData> => {
      const data = await fetchJson<{
        success?: boolean
        message?: string
        ip?: string
        country?: string
        country_code?: string
        region?: string
        city?: string
        connection?: {
          isp?: string
          org?: string
        }
      }>('https://ipwho.is/', 3500, runSignal)

      if (data.success === false || !data.ip) {
        throw new Error(data.message || 'ipwho.is unavailable')
      }

      return {
        ip: data.ip,
        isp: data.connection?.isp || data.connection?.org || '未知运营商',
        location: [data.country, data.city || data.region].filter(Boolean).join(' · ') || '未知位置',
        countryCode: normalizeCountryCode(data.country_code),
      }
    },
    async (runSignal: AbortSignal): Promise<VisitorGeoData> => {
      const data = await fetchJson<{
        ip?: string
        company?: {
          name?: string
        }
        asn?: {
          org?: string
          descr?: string
          country?: string
        }
        datacenter?: {
          datacenter?: string
          country?: string
          region?: string
          city?: string
        }
        location?: {
          country?: string
          country_code?: string
          state?: string
          city?: string
        }
      }>('https://api.ipapi.is/', 3500, runSignal)

      if (!data.ip) {
        throw new Error('ipapi.is unavailable')
      }

      return {
        ip: data.ip,
        isp: data.asn?.org || data.company?.name || data.datacenter?.datacenter || data.asn?.descr || '未知运营商',
        location: [
          data.location?.country || data.datacenter?.country,
          data.location?.city || data.location?.state || data.datacenter?.city || data.datacenter?.region,
        ].filter(Boolean).join(' · ') || '未知位置',
        countryCode: normalizeCountryCode(data.location?.country_code) || normalizeCountryCode(data.asn?.country),
      }
    },
    async (runSignal: AbortSignal): Promise<VisitorGeoData> => {
      const data = await fetchJson<{
        error?: boolean
        reason?: string
        ip?: string
        org?: string
        country_name?: string
        country_code?: string
        region?: string
        city?: string
      }>('https://ipapi.co/json/', 3500, runSignal)

      if (data.error || !data.ip) {
        throw new Error(data.reason || 'ipapi unavailable')
      }

      return {
        ip: data.ip,
        isp: data.org || '未知运营商',
        location: [data.country_name, data.city || data.region].filter(Boolean).join(' · ') || '未知位置',
        countryCode: normalizeCountryCode(data.country_code),
      }
    },
    async (runSignal: AbortSignal): Promise<VisitorGeoData> => {
      const data = await fetchJson<{
        code: number
        data?: {
          ip?: string
          isp?: string
          country?: string
          province?: string
          city?: string
          countryCode?: string
        }
      }>('https://api.vore.top/api/IPdata', 4000, runSignal)

      if (data.code !== 0 || !data.data?.ip) {
        throw new Error('vore unavailable')
      }

      return {
        ip: data.data.ip,
        isp: data.data.isp || '未知运营商',
        location: [data.data.country, data.data.city || data.data.province].filter(Boolean).join(' · ') || '未知位置',
        countryCode: normalizeCountryCode(data.data.countryCode),
      }
    },
  ]

  // 先试主源；若 1.2s 内无响应或失败，再并发竞速其余备用源并及时中止多余请求。
  const raceController = new AbortController()
  const onParentAbort = () => raceController.abort()
  if (signal.aborted)
    raceController.abort()
  else
    signal.addEventListener('abort', onParentAbort, { once: true })

  try {
    const primary = loaders[0]!(raceController.signal)
    const fallbackPromise = new Promise<VisitorGeoData>((resolve, reject) => {
      let started = false
      let timer: number | undefined
      const startFallbacks = () => {
        if (started)
          return
        started = true
        if (raceController.signal.aborted) {
          reject(new Error('Aborted'))
          return
        }
        void Promise.any(loaders.slice(1).map(load => load(raceController.signal)))
          .then(resolve, reject)
      }
      const onRaceAbort = () => {
        window.clearTimeout(timer)
        if (!started) {
          started = true
          reject(new Error('Aborted'))
        }
      }
      if (raceController.signal.aborted) {
        onRaceAbort()
        return
      }
      raceController.signal.addEventListener('abort', onRaceAbort, { once: true })
      timer = window.setTimeout(startFallbacks, 1200)
      primary.then(
        () => window.clearTimeout(timer),
        () => {
          window.clearTimeout(timer)
          startFallbacks()
        },
      )
    })

    const result = await Promise.any([primary, fallbackPromise])
    raceController.abort()
    return result
  }
  catch {
    return null
  }
  finally {
    raceController.abort()
    signal.removeEventListener('abort', onParentAbort)
  }
}

function handleFlagError(): void {
  flagVisible.value = false
}

function readCachedVisitorGeo(): VisitorGeoData | null {
  if (typeof sessionStorage === 'undefined')
    return null
  try {
    const raw = sessionStorage.getItem(VISITOR_GEO_CACHE_KEY)
    if (!raw)
      return null
    const parsed = JSON.parse(raw) as Partial<VisitorGeoData> & { savedAt?: unknown }
    const age = typeof parsed.savedAt === 'number'
      ? Date.now() - parsed.savedAt
      : Number.NaN
    if (!Number.isFinite(age) || age < 0 || age > VISITOR_GEO_CACHE_TTL_MS) {
      sessionStorage.removeItem(VISITOR_GEO_CACHE_KEY)
      return null
    }
    const cachedIp = typeof parsed.ip === 'string'
      ? parsed.ip.trim()
      : ''
    const cachedIsp = typeof parsed.isp === 'string'
      ? parsed.isp.trim()
      : ''
    const cachedLocation = typeof parsed.location === 'string'
      ? parsed.location.trim()
      : ''
    if (!cachedIp || !cachedIsp || !cachedLocation) {
      sessionStorage.removeItem(VISITOR_GEO_CACHE_KEY)
      return null
    }
    return {
      ip: cachedIp,
      isp: cachedIsp,
      location: cachedLocation,
      countryCode: normalizeCountryCode(typeof parsed.countryCode === 'string'
        ? parsed.countryCode
        : ''),
    }
  }
  catch {
    try {
      sessionStorage.removeItem(VISITOR_GEO_CACHE_KEY)
    }
    catch {}
    return null
  }
}

function writeCachedVisitorGeo(geo: VisitorGeoData): void {
  if (typeof sessionStorage === 'undefined')
    return
  try {
    sessionStorage.setItem(VISITOR_GEO_CACHE_KEY, JSON.stringify({
      ...geo,
      savedAt: Date.now(),
    }))
  }
  catch {}
}

function handleDocumentPointerDown(event: PointerEvent): void {
  const card = cardRef.value
  if (!card || !event.target || card.contains(event.target as Node))
    return
  expand.value = false
}

function handleDocumentKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape')
    expand.value = false
}

function removeExpandListeners(): void {
  if (typeof document === 'undefined')
    return
  document.removeEventListener('pointerdown', handleDocumentPointerDown, true)
  document.removeEventListener('keydown', handleDocumentKeydown, true)
}

watch(expand, (isExpanded) => {
  if (typeof document === 'undefined')
    return
  if (isExpanded) {
    document.addEventListener('pointerdown', handleDocumentPointerDown, true)
    document.addEventListener('keydown', handleDocumentKeydown, true)
  }
  else {
    removeExpandListeners()
  }
})

const geoAbortController = new AbortController()

onBeforeUnmount(() => {
  geoAbortController.abort()
  removeExpandListeners()
})

onMounted(async () => {
  const client = detectClient()
  device.value = client.device
  browser.value = client.browser
  visitTime.value = formatVisitTime(new Date())

  const cachedGeo = readCachedVisitorGeo()
  const geo = cachedGeo ?? await fetchVisitorGeo(geoAbortController.signal)
  if (geoAbortController.signal.aborted)
    return
  if (geo) {
    if (!cachedGeo)
      writeCachedVisitorGeo(geo)
    ip.value = geo.ip
    isp.value = geo.isp
    location.value = geo.location
    countryCode.value = geo.countryCode
    appStore.visitorCountryCode = geo.countryCode || null
  }
  else {
    ip.value = '暂无法获取'
    isp.value = '网络信息不可用'
    location.value = '网络访客'
  }

  loading.value = false
})
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-30 flex justify-center px-3">
    <div
      ref="cardRef"
      role="button"
      tabindex="0"
      :aria-expanded="expand"
      aria-label="展开或收起访客信息"
      class="pointer-events-auto relative max-w-full cursor-pointer overflow-hidden p-1.5 px-3 shadow-[-1px_-1px_0_var(--background),0_0_16px_rgba(0,0,0,0.06)] bg-background/45 backdrop-blur-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      :class="[
        !appStore.disablePageAnimation && 'transition-[border-radius,transform,background-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
        expand
          ? 'rounded-lg -translate-y-1 bg-background/58 shadow-[-1px_-1px_0_var(--background),0_10px_28px_rgba(0,0,0,0.1)]'
          : 'rounded-xl',
      ]"
      @click="expand = !expand"
      @keydown.enter.prevent="expand = !expand"
      @keydown.space.prevent="expand = !expand"
    >
      <TransitionGroup
        :css="!appStore.disablePageAnimation"
        tag="div"
        name="visitor-pill"
        class="relative transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        :class="[expand ? 'grid grid-cols-2 items-start justify-start gap-x-3 gap-y-2' : 'flex flex-nowrap items-center justify-center gap-x-3 gap-y-1']"
      >
        <div
          v-for="(item, index) in visibleRows" :key="item.icon"
          class="flex min-w-0 items-center gap-1 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          :style="getItemTransitionStyle(index)"
        >
          <img
            v-if="item.icon === 'tabler:world-pin' && flagSrc && flagVisible" :src="flagSrc" :alt="countryCode"
            class="w-4 h-auto max-h-4 rounded-xs drop-shadow-[0_0_2px_rgba(0,0,0,0.1)]" @error="handleFlagError"
          >
          <div
            v-else
            class="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          >
            <Icon :icon="item.icon" :width="14" :height="14" />
          </div>
          <div
            class="min-w-0 transition-[opacity,transform] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)]"
            :class="[expand || !index ? 'block opacity-100 translate-y-0' : 'hidden md:block md:opacity-100', !expand && index ? 'md:translate-y-0' : '']"
          >
            <div v-if="loading" class="h-2 w-15 rounded-full bg-muted/70" :class="!appStore.disablePageAnimation && 'animate-pulse'" />
            <p v-else class="max-w-30 truncate text-xs font-medium text-foreground/80 sm:max-w-50">
              {{ item.value }}
            </p>
          </div>
        </div>
      </TransitionGroup>
    </div>
  </div>
</template>

<style scoped>
.visitor-pill-enter-active,
.visitor-pill-leave-active,
.visitor-pill-move {
  transition:
    opacity 220ms ease,
    transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
}

.visitor-pill-enter-active {
  transition-delay: var(--visitor-pill-delay, 0ms);
}

.visitor-pill-enter-from,
.visitor-pill-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.96);
}

.visitor-pill-leave-active {
  position: absolute;
}

@media (prefers-reduced-motion: reduce) {
  .animate-pulse {
    animation: none;
  }

  .visitor-pill-enter-active,
  .visitor-pill-leave-active,
  .visitor-pill-move {
    transition: none;
  }

  .visitor-pill-enter-from,
  .visitor-pill-leave-to {
    opacity: 1;
    transform: none;
  }
}
</style>
