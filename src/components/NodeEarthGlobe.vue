<script setup lang="ts">
import type { Arc, COBEOptions, Globe } from 'cobe'
import type { ComponentPublicInstance } from 'vue'
import type { NodeData } from '@/stores/nodes'
import { Icon } from '@iconify/vue'
import {
  useDocumentVisibility,
  useElementSize,
  useElementVisibility,
  usePreferredReducedMotion,
  useRafFn,
} from '@vueuse/core'
import createGlobe from 'cobe'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useAppStore } from '@/stores/app'
import { useNodesStore } from '@/stores/nodes'
import { getApiAssetUrl } from '@/utils/api'
import { getCoordByCode, getCountryCodeFromRegion } from '@/utils/geoHelper'
import { formatBytesPerSecondSplit } from '@/utils/helper'

const props = defineProps<{
  nodes?: NodeData[]
}>()

const appStore = useAppStore()
const nodesStore = useNodesStore()

const displayNodes = computed(() => props.nodes ?? nodesStore.earthNodes)

const containerRef = ref<HTMLDivElement>()
const canvasRef = ref<HTMLCanvasElement>()
const { width: containerWidth, height: containerHeight } = useElementSize(containerRef)

const documentVisibility = useDocumentVisibility()
const elementVisible = useElementVisibility(containerRef)
const reducedMotion = usePreferredReducedMotion()
const shouldRender = computed(() => documentVisibility.value === 'visible' && elementVisible.value)
const shouldAutoRotate = computed(() => appStore.earthViewMode !== 'earth-stop' && !appStore.disablePageAnimation && reducedMotion.value !== 'reduce')

let globe: Globe | null = null
const INITIAL_THETA = 0.22
const MIN_THETA = -0.65
const MAX_THETA = 0.65
const CHINA_COORD = getCoordByCode('CN') ?? [35.8617, 104.1954]
const DEFAULT_PHI = normalizePhi(-Math.PI / 2 - CHINA_COORD[1] * Math.PI / 180)
const GLOBE_RADIUS = 0.8
const GLOBE_SCALE = 1
const MARKER_ELEVATION = 0
const ORIENTATION_DAMPING = 0.22
const ORIENTATION_IDLE_EPSILON = 1e-4
let phi = DEFAULT_PHI
let targetPhi = phi
let theta = INITIAL_THETA
let targetTheta = INITIAL_THETA
let isPointerDown = false
let lastPointerX = 0
let lastPointerY = 0
let initialFrameId: number | null = null

function normalizePhi(value: number): number {
  const circle = Math.PI * 2
  let next = value % circle
  if (next <= -Math.PI)
    next += circle
  if (next > Math.PI)
    next -= circle
  return next
}

function clampTheta(value: number): number {
  return Math.min(Math.max(value, MIN_THETA), MAX_THETA)
}

function resetStoppedView() {
  phi = DEFAULT_PHI
  targetPhi = DEFAULT_PHI
  theta = INITIAL_THETA
  targetTheta = INITIAL_THETA
}

function hasPendingOrientationMotion(): boolean {
  return Math.abs(targetPhi - phi) >= ORIENTATION_IDLE_EPSILON
    || Math.abs(targetTheta - theta) >= ORIENTATION_IDLE_EPSILON
}

// 减少高采样导致的性能问题
function getCappedDpr(): number {
  if (typeof window === 'undefined')
    return 1
  return Math.min(window.devicePixelRatio || 1, 2)
}

interface RegionCluster {
  code: string
  coord: [number, number]
  servers: number
  onlineServers: number
}

function clusterKey(c: RegionCluster) {
  return `${c.code}:${c.servers}:${c.onlineServers}`
}

interface RegionRate {
  up: number
  down: number
}

// 节点按地区聚合
const regionClusters = computed<RegionCluster[]>(() => {
  const map = new Map<string, RegionCluster>()
  for (const node of displayNodes.value) {
    const code = getCountryCodeFromRegion(node.region)
    if (!code)
      continue
    const coord = getCoordByCode(code)
    if (!coord)
      continue

    let entry = map.get(code)
    if (!entry) {
      entry = {
        code,
        coord,
        servers: 0,
        onlineServers: 0,
      }
      map.set(code, entry)
    }
    entry.servers += 1
    if (node.online)
      entry.onlineServers += 1
  }
  return Array.from(map.values()).sort((a, b) => b.servers - a.servers)
})

const displayNodeIds = computed(() => new Set(displayNodes.value.map(node => node.uuid)))
const regionRates = computed<Map<string, RegionRate>>(() => {
  const map = new Map<string, RegionRate>()
  // 保留当前分组范围，同时从实时节点读取速率。
  for (const node of nodesStore.nodes) {
    if (!node.online || !displayNodeIds.value.has(node.uuid))
      continue
    const code = getCountryCodeFromRegion(node.region)
    if (!code)
      continue
    let entry = map.get(code)
    if (!entry) {
      entry = { up: 0, down: 0 }
      map.set(code, entry)
    }
    entry.up += node.net_out || 0
    entry.down += node.net_in || 0
  }
  return map
})

const arcsEnabled = computed(() => appStore.visitorInfoCardEnabled && appStore.visitorCountryCode != null)
const userCoord = computed<[number, number] | null>(() => {
  if (!appStore.visitorInfoCardEnabled)
    return null
  return getCoordByCode(appStore.visitorCountryCode)
})

const clusterOverlayEls = new Map<string, HTMLDivElement>()
const clusterOverlayVisible = new Map<string, boolean>()
const clusterOverlayRefBinders = new Map<string, (el: Element | ComponentPublicInstance | null) => void>()

interface ProjectionFrame {
  width: number
  height: number
  aspect: number
  cosTheta: number
  sinTheta: number
  cosPhi: number
  sinPhi: number
  markerRadius: number
  visibleThreshold: number
}

function createProjectionFrame(): ProjectionFrame {
  const { width, height } = getRenderSize()
  return {
    width,
    height,
    aspect: height > 0
      ? width / height
      : 1,
    cosTheta: Math.cos(theta),
    sinTheta: Math.sin(theta),
    cosPhi: Math.cos(phi),
    sinPhi: Math.sin(phi),
    markerRadius: GLOBE_RADIUS + MARKER_ELEVATION,
    visibleThreshold: GLOBE_RADIUS * GLOBE_RADIUS,
  }
}

function coordToGlobePoint([lat, lon]: [number, number]): [number, number, number] {
  const latRad = lat * Math.PI / 180
  const lonRad = lon * Math.PI / 180 - Math.PI
  const cosLat = Math.cos(latRad)
  return [
    -cosLat * Math.cos(lonRad),
    Math.sin(latRad),
    cosLat * Math.sin(lonRad),
  ]
}

function getRenderSize() {
  const width = containerWidth.value || canvasRef.value?.clientWidth || 320
  const height = containerHeight.value || canvasRef.value?.clientHeight || width
  return { width, height }
}

// iOS Safari 对 cobe 内部 marker anchor 的 DOM/style 行为不稳定，
// overlay 改为组件内自行投影定位，避免回落到容器左上角。
function syncClusterOverlayPosition(cluster: RegionCluster, el: HTMLDivElement, frame: ProjectionFrame) {
  if (frame.width <= 0 || frame.height <= 0) {
    if (clusterOverlayVisible.get(cluster.code) !== false) {
      clusterOverlayVisible.set(cluster.code, false)
      el.style.opacity = '0'
      el.style.filter = 'blur(20px)'
    }
    return
  }

  const [baseX, baseY, baseZ] = coordToGlobePoint(cluster.coord)
  const x = baseX * frame.markerRadius
  const y = baseY * frame.markerRadius
  const z = baseZ * frame.markerRadius
  const screenX = frame.cosPhi * x + frame.sinPhi * z
  const screenY = frame.sinPhi * frame.sinTheta * x + frame.cosTheta * y - frame.cosPhi * frame.sinTheta * z
  const visible = (
    -frame.sinPhi * frame.cosTheta * x + frame.sinTheta * y + frame.cosPhi * frame.cosTheta * z >= 0
    || screenX * screenX + screenY * screenY >= frame.visibleThreshold
  )
  const xPx = ((screenX / frame.aspect) * GLOBE_SCALE + 1) * frame.width / 2
  const yPx = ((-screenY) * GLOBE_SCALE + 1) * frame.height / 2

  el.style.transform = `translate3d(${xPx}px, ${yPx}px, 0)`
  if (clusterOverlayVisible.get(cluster.code) !== visible) {
    clusterOverlayVisible.set(cluster.code, visible)
    el.style.opacity = visible ? '1' : '0'
    el.style.filter = visible ? 'blur(0px)' : 'blur(20px)'
  }
}

function syncClusterOverlayPositions() {
  const frame = createProjectionFrame()
  for (const cluster of regionClusters.value) {
    const el = clusterOverlayEls.get(cluster.code)
    if (!el)
      continue
    syncClusterOverlayPosition(cluster, el, frame)
  }
}

function setClusterOverlayEl(code: string, el: Element | ComponentPublicInstance | null) {
  if (el instanceof HTMLDivElement) {
    el.style.willChange = 'transform, opacity, filter'
    clusterOverlayEls.set(code, el)
    clusterOverlayVisible.delete(code)

    const cluster = regionClusters.value.find(item => item.code === code)
    if (cluster) {
      syncClusterOverlayPosition(cluster, el, createProjectionFrame())
    }
    else {
      clusterOverlayVisible.set(code, false)
      el.style.opacity = '0'
      el.style.filter = 'blur(20px)'
    }
    return
  }

  clusterOverlayEls.delete(code)
  clusterOverlayVisible.delete(code)
}

function bindClusterOverlayRef(code: string): (el: Element | ComponentPublicInstance | null) => void {
  const existingBinder = clusterOverlayRefBinders.get(code)
  if (existingBinder)
    return existingBinder

  const binder = (el: Element | ComponentPublicInstance | null) => setClusterOverlayEl(code, el)
  clusterOverlayRefBinders.set(code, binder)
  return binder
}

// 从各地区汇聚到用户当前位置；无用户坐标时回退到 hub 拓扑
const arcs = computed<Arc[]>(() => {
  const clusters = regionClusters.value
  const user = userCoord.value
  if (!arcsEnabled.value || !user || clusters.length === 0)
    return []
  return clusters.map(cluster => ({
    from: cluster.coord,
    to: user,
  }))
})

const themeColors = computed(() => {
  if (appStore.isDark) {
    return {
      dark: 1,
      mapBrightness: 4,
      baseColor: [0.32, 0.33, 0.4] as [number, number, number],
      markerColor: [0.4, 0.7, 1.0] as [number, number, number],
      glowColor: [0.2, 0.25, 0.45] as [number, number, number],
      arcColor: [0.45, 0.75, 1.0] as [number, number, number],
    }
  }
  return {
    dark: 0,
    mapBrightness: 6,
    baseColor: [1, 1, 1] as [number, number, number],
    markerColor: [0.21, 0.51, 0.93] as [number, number, number],
    glowColor: [1, 1, 1] as [number, number, number],
    arcColor: [0.21, 0.51, 0.93] as [number, number, number],
  }
})

function buildInitialOptions(): COBEOptions {
  const colors = themeColors.value
  const { width, height } = getRenderSize()
  return {
    devicePixelRatio: getCappedDpr(),
    width,
    height,
    phi,
    theta,
    dark: colors.dark,
    diffuse: 1.2,
    mapSamples: 10000, // 地图采样点数，默认 16000
    mapBrightness: colors.mapBrightness,
    baseColor: colors.baseColor,
    markerColor: colors.markerColor,
    glowColor: colors.glowColor,
    arcs: arcs.value,
    arcColor: colors.arcColor,
    arcWidth: 0.8,
    arcHeight: 0.4,
    markerElevation: MARKER_ELEVATION,
  }
}

function updateGlobeFrame(size?: { width: number, height: number }) {
  if (!globe)
    return
  // Passing dimensions resets Cobe's drawing buffer, even when the size is unchanged.
  globe.update({ phi, theta, ...size })
  syncClusterOverlayPositions()
}

// phi 收敛/静止时自动暂停 rAF，WebGL + overlay 位置更新双双归零
const { pause: pauseRaf, resume: resumeRaf } = useRafFn(
  () => {
    if (!globe)
      return
    const prevPhi = phi
    const prevTheta = theta
    if (!isPointerDown && shouldAutoRotate.value)
      targetPhi += 0.002
    const damping = isPointerDown ? 0.35 : ORIENTATION_DAMPING
    phi += (targetPhi - phi) * damping
    theta += (targetTheta - theta) * damping

    // 防止长时间自转后 phi 数值无限增大，成对平移保持差值不变
    if (Math.abs(phi) > Math.PI * 100) {
      const wrapped = normalizePhi(phi)
      const shift = wrapped - phi
      phi = wrapped
      targetPhi += shift
    }

    if (
      Math.abs(phi - prevPhi) < ORIENTATION_IDLE_EPSILON
      && Math.abs(theta - prevTheta) < ORIENTATION_IDLE_EPSILON
    ) {
      if (!isPointerDown && !shouldAutoRotate.value) {
        phi = targetPhi
        theta = targetTheta
        updateGlobeFrame()
        pauseRaf()
      }
      return
    }
    updateGlobeFrame()
  },
  { immediate: false },
)

function syncRafState() {
  if (!globe)
    return

  if (shouldRender.value && (shouldAutoRotate.value || isPointerDown || hasPendingOrientationMotion())) {
    resumeRaf()
    return
  }

  pauseRaf()
  if (shouldRender.value)
    updateGlobeFrame()
}

function startGlobe() {
  if (!canvasRef.value)
    return
  if (appStore.earthViewMode === 'earth-stop') {
    resetStoppedView()
  }
  globe = createGlobe(canvasRef.value, buildInitialOptions())
  syncClusterOverlayPositions()
  // 静止地球没有自转帧，首帧需要在实际尺寸稳定后主动重绘一次。
  initialFrameId = requestAnimationFrame(() => {
    initialFrameId = null
    updateGlobeFrame()
  })
  // documentVisibility 同步可读；useElementVisibility 需等 IntersectionObserver 首回调
  // 先按"前台"启动，若实际不可见，shouldRender 的 watch 会在下一帧 pause
  syncRafState()
}

// cobe 不会清理自己创建的 wrapper，这里手动收尾。
function stopGlobe() {
  if (initialFrameId !== null) {
    cancelAnimationFrame(initialFrameId)
    initialFrameId = null
  }
  pauseRaf()
  globe?.destroy()
  globe = null
  if (canvasRef.value && containerRef.value) {
    const cobeWrapper = canvasRef.value.parentElement
    if (cobeWrapper && cobeWrapper !== containerRef.value) {
      // Keep the canvas before the overlays so Cobe's next wrapper remains below them.
      containerRef.value.insertBefore(canvasRef.value, containerRef.value.firstChild)
      cobeWrapper.remove()
    }
  }
}

function rebuildGlobe() {
  stopGlobe()
  startGlobe()
}

onMounted(() => {
  startGlobe()
})

onBeforeUnmount(() => {
  stopGlobe()
})

// 切换主题时重建 globe
watch(() => appStore.isDark, () => {
  rebuildGlobe()
})

watch(
  [containerWidth, containerHeight],
  ([width, height]) => {
    if (!globe || width <= 0 || height <= 0)
      return
    updateGlobeFrame({ width, height })
  },
)

watch(
  () => appStore.earthViewMode,
  (mode) => {
    if (mode === 'earth-stop')
      resetStoppedView()
    syncRafState()
  },
)

watch(
  [
    () => regionClusters.value.map(clusterKey).join(','),
    userCoord,
  ],
  async () => {
    if (!globe)
      return
    globe.update({ arcs: arcs.value })
    await nextTick()
    syncClusterOverlayPositions()
  },
)

watch([shouldRender, shouldAutoRotate], () => {
  if (!globe)
    return
  syncRafState()
})

function onPointerDown(e: PointerEvent) {
  isPointerDown = true
  lastPointerX = e.clientX
  lastPointerY = e.clientY
  const target = e.currentTarget as HTMLElement
  target.setPointerCapture(e.pointerId)
  syncRafState()
}
function onPointerMove(e: PointerEvent) {
  if (!isPointerDown)
    return
  const deltaX = e.clientX - lastPointerX
  const deltaY = e.clientY - lastPointerY
  lastPointerX = e.clientX
  lastPointerY = e.clientY
  targetPhi += deltaX / 200
  if (e.pointerType !== 'touch')
    targetTheta = clampTheta(targetTheta + deltaY / 300)
}
function onPointerUp(e: PointerEvent) {
  isPointerDown = false
  const target = e.currentTarget as HTMLElement
  if (target.hasPointerCapture(e.pointerId))
    target.releasePointerCapture(e.pointerId)
  syncRafState()
}

const totalServers = computed(() => displayNodes.value.length)
const onlineServers = computed(() => displayNodes.value.filter(node => node.online).length)
const offlineServers = computed(() => totalServers.value - onlineServers.value)

function rateFor(code: string): RegionRate {
  return regionRates.value.get(code) ?? { up: 0, down: 0 }
}

function formatRate(bytesPerSec: number): string {
  const { value, unit } = formatBytesPerSecondSplit(bytesPerSec, appStore.byteDecimals)
  return `${value} ${unit}`
}
</script>

<template>
  <div ref="containerRef" class="relative aspect-square w-full max-w-md mx-auto -translate-y-6 md:-translate-y-12">
    <canvas
      ref="canvasRef"
      class="earth-globe-canvas absolute inset-0 w-full h-full select-none touch-pan-y touch-pinch-zoom cursor-grab active:cursor-grabbing"
      @pointerdown="onPointerDown" @pointermove="onPointerMove" @pointerup="onPointerUp" @pointercancel="onPointerUp"
    />

    <template v-for="cluster in regionClusters" :key="cluster.code">
      <div
        :ref="bindClusterOverlayRef(cluster.code)"
        class="absolute -top-7.5 left-0 pointer-events-none rounded backdrop-blur transition-[opacity,filter] duration-500"
      >
        <img
          :src="getApiAssetUrl(`flags/${cluster.code.toLowerCase()}.svg`)" :alt="cluster.code"
          class="size-4 block absolute -bottom-2 -left-2 z-1 drop-shadow-[0_0_2px_rgba(0,0,0,0.1)]"
        >
        <div class="relative z-2 bg-background/60 rounded py-0.5 px-1 text-xs zoom-80 items-start justify-center text-nowrap">
          <div class="text-green-600 dark:text-green-400">
            <Icon icon="tabler:chevron-up" width="12" height="12" class="mr-0.5 inline-block align-[-0.14em]" />{{ formatRate(rateFor(cluster.code).up) }}
          </div>
          <div class="text-blue-600 dark:text-blue-400">
            <Icon icon="tabler:chevron-down" width="12" height="12" class="mr-0.5 inline-block align-[-0.14em]" />{{ formatRate(rateFor(cluster.code).down) }}
          </div>
        </div>
      </div>
    </template>

    <div
      v-if="totalServers > 0"
      class="absolute top-6 md:top-12 left-0 text-[10px] text-muted-foreground pointer-events-none flex gap-2 items-center backdrop-blur-lg bg-background/60 rounded px-2 py-0.5"
    >
      <div v-if="onlineServers > 0" class="flex items-center gap-1">
        <span class="inline-block size-1.5 rounded-full bg-green-600" :class="!appStore.disablePageAnimation && 'animate-pulse'" />
        <span class="text-green-600 dark:text-green-400">{{ onlineServers }}</span>
      </div>
      <div v-if="offlineServers > 0" class="flex items-center gap-1">
        <span class="inline-block size-1.5 rounded-full bg-yellow-600" :class="!appStore.disablePageAnimation && 'animate-pulse'" />
        <span class="text-yellow-600 dark:text-yellow-400">{{ offlineServers }}</span>
      </div>
      <!-- <div v-if="totalServers > 0" class="flex items-center gap-1">
        <span class="inline-block size-1.5 rounded-full bg-blue-600 animate-pulse" />
        <span class="text-blue-600">{{ totalServers }}</span>
      </div> -->
    </div>
  </div>
</template>

<style scoped>
.earth-globe-canvas {
  contain: layout paint;
}

@media (prefers-reduced-motion: reduce) {
  .animate-pulse {
    animation: none;
  }
}
</style>
