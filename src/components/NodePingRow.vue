<script setup lang="ts">
import type { NodeData } from '@/stores/nodes'
import { Icon } from '@iconify/vue'
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from 'reka-ui'
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { DataTooltip } from '@/components/ui/data-tooltip'
import { useBackgroundSurface } from '@/composables/useBackgroundSurface'
import { useNodePingDisplay } from '@/composables/useNodePingDisplay'
import { observeElementWidth, useSharedDevicePixelRatio } from '@/composables/useSharedBrowserState'
import { useAppStore } from '@/stores/app'
import { useNodesStore } from '@/stores/nodes'
import { message } from '@/utils/message'

const props = defineProps<{ node: NodeData, lineKey: string, index: number, lines: string[] }>()
const emit = defineEmits<{ pingClick: [] }>()

const appStore = useAppStore()
const nodesStore = useNodesStore()
const { pickSurfaceClass } = useBackgroundSurface()
const name = computed(() => props.node.ping?.[props.lineKey]?.name ?? props.lineKey)
const { latencyDisplay, lossDisplay, latencyPanelTooltip, lossPanelTooltip, latencyRenderBars, lossRenderBars } = useNodePingDisplay(() => props.node.uuid, () => props.lineKey)
const panels = computed(() => [
  { name: '延迟', bars: latencyRenderBars.value },
  { name: '丢包', bars: lossRenderBars.value },
])
const hoveredBar = ref<{ panel: string, index: number } | null>(null)
const historyPanels = useTemplateRef<InstanceType<typeof DataTooltip>[]>('historyPanels')
const panelWidth = ref(0)
let stopWidthObserve: (() => void) | null = null

watch(
  () => historyPanels.value?.[0]?.$el as Element | undefined,
  (el) => {
    stopWidthObserve?.()
    stopWidthObserve = null
    if (!el)
      return
    panelWidth.value = el instanceof HTMLElement
      ? el.clientWidth
      : el.getBoundingClientRect().width
    stopWidthObserve = observeElementWidth(el, (width) => {
      panelWidth.value = width
    })
  },
  { flush: 'post', immediate: true },
)

onBeforeUnmount(() => {
  stopWidthObserve?.()
  stopWidthObserve = null
})

const { pixelRatio } = useSharedDevicePixelRatio()
const barLayout = computed(() => {
  const ratio = pixelRatio.value
  const count = nodesStore.pingHistoryBarCount
  const width = Math.floor(panelWidth.value * ratio)
  // Before the first measure, fall back to a percentage layout so bars stay visible.
  if (width <= 0) {
    return {
      vars: { '--bar-w': `calc(${100 / count}% - 1px)`, '--bar-h': '5px' },
      lefts: Array.from({ length: count }, (_, index) => `${(index * 100) / count}%`),
    }
  }
  const minGap = Math.max(1, Math.ceil(ratio))
  const idealBarWidth = Math.floor((width - (count - 1) * minGap) / count)
  const fallbackBarWidth = Math.floor((width - (count - 1)) / count)
  // Keep at least 1 CSS pixel between bars when room allows; at tiny scales fall back to 1 device pixel.
  const barWidth = Math.max(1, idealBarWidth >= 2
    ? idealBarWidth
    : fallbackBarWidth)
  const step = count > 1
    ? (width - barWidth) / (count - 1)
    : 0

  // Keep bars and their relative positions on device pixels; put rounding differences in gaps.
  return {
    vars: { '--bar-w': `${barWidth / ratio}px`, '--bar-h': `${Math.round(5 * ratio) / ratio}px` },
    lefts: Array.from({ length: count }, (_, index) => `${Math.round(index * step) / ratio}px`),
  }
})

function updateHoveredBar(panelName: string, count: number, event: PointerEvent) {
  if (event.pointerType !== 'mouse' || count <= 0)
    return
  const target = event.currentTarget as HTMLElement | null
  if (!target)
    return
  const rect = target.getBoundingClientRect()
  if (rect.width <= 0)
    return
  const progress = Math.min(0.999999, Math.max(0, (event.clientX - rect.left) / rect.width))
  const index = Math.floor(progress * count)
  if (hoveredBar.value?.panel !== panelName || hoveredBar.value.index !== index)
    hoveredBar.value = { panel: panelName, index }
}

function getPanelTooltip(panelName: string, bars: typeof latencyRenderBars.value): string | undefined {
  const index = hoveredBar.value?.panel === panelName
    ? hoveredBar.value.index
    : bars.length - 1
  return bars[index]?.tooltip
}

async function selectLine(key: string) {
  try {
    await appStore.updateNodePingLines(props.node.uuid, props.index, key, Object.keys(props.node.ping ?? {}))
  }
  catch (error) {
    message.error(error instanceof Error
      ? error.message
      : '线路保存失败，请重试')
  }
}
</script>

<template>
  <div class="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]" @click.stop @keydown.stop>
    <div class="flex min-w-0 items-center justify-between gap-1">
      <DropdownMenuRoot v-if="appStore.isLoggedIn" :modal="false">
        <DropdownMenuTrigger as-child>
          <button
            type="button" class="min-w-0 truncate rounded text-left hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            :disabled="appStore.savingPingLines.has(`${node.uuid}:${index}`)" :title="name" :aria-label="`切换${name}线路`"
          >
            {{ name }}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuPortal>
          <DropdownMenuContent
            align="start" :side-offset="4" :collision-padding="8"
            class="z-50 max-h-64 min-w-32 overflow-y-auto rounded-md border border-border/80 p-1 text-xs text-popover-foreground shadow-md"
            :class="[
              pickSurfaceClass('bg-popover', 'bg-popover/90 backdrop-blur-xl'),
              !appStore.disablePageAnimation && 'motion-safe:data-[state=open]:animate-in motion-safe:data-[state=closed]:animate-out motion-safe:data-[state=closed]:fade-out-0 motion-safe:data-[state=open]:fade-in-0 motion-safe:data-[state=closed]:zoom-out-95 motion-safe:data-[state=open]:zoom-in-95',
            ]"
            @click.stop
          >
            <DropdownMenuItem
              v-for="(entry, key) in node.ping" :key="key"
              class="flex cursor-pointer items-center justify-between gap-4 rounded px-2 py-1.5 outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
              :class="{ 'bg-accent': key === lineKey }"
              :disabled="key === lineKey" @select="selectLine(String(key))"
            >
              <span>{{ entry.name }}</span>
              <Icon v-if="key === lineKey" icon="tabler:check" class="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span v-else-if="lines.includes(String(key))" class="text-muted-foreground">互换</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenuPortal>
      </DropdownMenuRoot>
      <span v-else class="truncate" :title="name">{{ name }}</span>
      <DataTooltip as="button" type="button" placement="cursor" class="shrink-0 rounded font-medium tabular-nums text-foreground/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" :content="latencyPanelTooltip" :aria-label="`${name} 延迟 ${latencyDisplay}`" @click="emit('pingClick')">
        {{ latencyDisplay }}
      </DataTooltip>
    </div>
    <DataTooltip as="button" type="button" placement="cursor" class="rounded text-right font-medium tabular-nums text-foreground/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" :content="lossPanelTooltip" :aria-label="`${name} 丢包 ${lossDisplay}`" @click="emit('pingClick')">
      {{ lossDisplay }}
    </DataTooltip>
    <DataTooltip
      v-for="panel in panels" :key="panel.name" ref="historyPanels" as="button" type="button" placement="cursor"
      :content="getPanelTooltip(panel.name, panel.bars)"
      content-class="whitespace-nowrap w-max px-1.5 !leading-[1.2] text-[11px]"
      class="block h-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      :style="barLayout.vars" :aria-label="`${name} ${panel.name}历史，查看图表`" @click="emit('pingClick')"
      @pointerenter="updateHoveredBar(panel.name, panel.bars.length, $event)"
      @pointermove="updateHoveredBar(panel.name, panel.bars.length, $event)"
      @pointerleave="hoveredBar?.panel === panel.name && (hoveredBar = null)"
    >
      <span
        v-for="(bar, barIndex) in panel.bars" :key="bar.key"
        class="pointer-events-none absolute top-1/2 h-(--bar-h) w-(--bar-w) -translate-y-1/2 rounded-[1px] transition-transform duration-150"
        :class="[bar.className, hoveredBar?.panel === panel.name && hoveredBar.index === barIndex && 'scale-y-200']"
        :style="{ left: barLayout.lefts[barIndex], backgroundColor: bar.color }"
      />
    </DataTooltip>
  </div>
</template>
