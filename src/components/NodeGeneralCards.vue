<script setup lang="ts">
import type { AcceptableValue } from 'reka-ui'
import type { NodeData } from '@/stores/nodes'
import type { CurrencyCode } from '@/utils/financeHelper'
import { Icon } from '@iconify/vue'
import { onClickOutside, useEventListener } from '@vueuse/core'
import {
  DropdownMenuContent,
  DropdownMenuItemIndicator,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from 'reka-ui'
import { computed, defineAsyncComponent, onMounted, ref, useId, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { CardX } from '@/components/ui/card-x'
import { DataTooltip } from '@/components/ui/data-tooltip'
import { useBackgroundSurface } from '@/composables/useBackgroundSurface'
import { useAppStore } from '@/stores/app'
import { useNodesStore } from '@/stores/nodes'
import * as financeHelper from '@/utils/financeHelper'
import { formatBytesPerSecondSplit, formatBytesSplit } from '@/utils/helper'

const props = defineProps<{
  nodes?: NodeData[]
  globeNodes?: NodeData[]
  transitionKey?: string
}>()

const NodeEarthGlobe = defineAsyncComponent(() => import('@/components/NodeEarthGlobe.vue'))
const NodeEarthMaps = defineAsyncComponent(() => import('@/components/NodeEarthMaps.vue'))

const appStore = useAppStore()
const { pickSurfaceClass } = useBackgroundSurface()
const nodesStore = useNodesStore()
const exchangeRates = ref(financeHelper.DEFAULT_EXCHANGE_RATES)
const exchangeRateBaseCurrency = ref<CurrencyCode>('CNY')
const excludeFreeNodes = ref(true)
const financeRateCurrencies: readonly CurrencyCode[] = financeHelper.DISPLAY_FINANCE_CURRENCIES
const summaryNodes = computed(() => props.nodes ?? nodesStore.nodes)
const financeNodes = computed(() => summaryNodes.value.filter(node => node.showPrice !== false))
const remainingValueNodes = computed(() => financeNodes.value.filter(node => node.showExpire !== false && node.expired_at))
const trafficNodes = computed(() => summaryNodes.value.filter(node => node.showTraffic !== false))
const summaryTransitionKey = computed(() => props.transitionKey ?? 'all')
const metricSwitchTransitionProps = computed(() => ({
  ...(appStore.disablePageAnimation
    ? { css: false }
    : { name: 'metric-switch', mode: 'out-in' as const }),
}))

const openFinanceCard = ref(false)
const currencyMenuOpen = ref(false)
const financeWrapperRef = ref<HTMLElement | null>(null)
const financeTriggerId = useId()
const financePanelId = useId()
const currentCurrencySymbol = computed(() => getCurrencyOptionSymbol(exchangeRateBaseCurrency.value))

function getCurrencyOptionSymbol(currency: CurrencyCode): string {
  return currency === 'JPY'
    ? '¥'
    : financeHelper.CURRENCY_SYMBOLS[currency]
}

watch(openFinanceCard, (open) => {
  if (!open)
    currencyMenuOpen.value = false
})

onClickOutside(financeWrapperRef, () => {
  if (openFinanceCard.value)
    openFinanceCard.value = false
}, {
  ignore: ['[data-finance-currency-menu]'],
})

useEventListener(document, 'keydown', (event: KeyboardEvent) => {
  if (event.key === 'Escape' && openFinanceCard.value && !currencyMenuOpen.value)
    closeFinanceCard()
})

function closeFinanceCard() {
  currencyMenuOpen.value = false
  openFinanceCard.value = false
  document.getElementById(financeTriggerId)?.focus()
}

function getMetricSwitchStyle(index: number): Record<string, string> {
  return {
    '--metric-switch-delay': `${index * 35}ms`,
  }
}

function setExchangeRateBaseCurrency(currency: AcceptableValue): void {
  if (typeof currency !== 'string')
    return
  const next = financeHelper.normalizeCurrency(currency)
  if (next === exchangeRateBaseCurrency.value)
    return
  exchangeRateBaseCurrency.value = next
  financeHelper.setStoredFinanceCurrency(next)
}

const totalSpeed = computed(() => {
  const onlineNodes = summaryNodes.value.filter(node => node.online)
  const up = onlineNodes.reduce((sum, node) => sum + (node.net_out || 0), 0)
  const down = onlineNodes.reduce((sum, node) => sum + (node.net_in || 0), 0)
  return { up, down }
})

const totalTraffic = computed(() => {
  const up = trafficNodes.value.reduce((sum, node) => sum + (node.net_total_up || 0), 0)
  const down = trafficNodes.value.reduce((sum, node) => sum + (node.net_total_down || 0), 0)
  return { up, down }
})

const formattedTrafficUp = computed(() => formatBytesSplit(totalTraffic.value.up, appStore.byteDecimals))
const formattedTrafficDown = computed(() => formatBytesSplit(totalTraffic.value.down, appStore.byteDecimals))
const totalTrafficTooltip = computed(() => formatBytesSplit(totalTraffic.value.up + totalTraffic.value.down, appStore.byteDecimals))

const formattedSpeedUp = computed(() => formatBytesPerSecondSplit(totalSpeed.value.up, appStore.byteDecimals))
const formattedSpeedDown = computed(() => formatBytesPerSecondSplit(totalSpeed.value.down, appStore.byteDecimals))

// ==================== 内存 / 硬盘 汇总 ====================
// used 仅统计在线节点（避免离线节点的历史残留数据干扰当前用量）；mem_total / disk_total 按全量库存统计
const totalMemory = computed(() => {
  let used = 0
  let total = 0
  for (const node of summaryNodes.value) {
    if (node.online)
      used += node.ram || 0
    total += node.mem_total || 0
  }
  return { used, total }
})

const totalDisk = computed(() => {
  let used = 0
  let total = 0
  for (const node of summaryNodes.value) {
    if (node.online)
      used += node.disk || 0
    total += node.disk_total || 0
  }
  return { used, total }
})

const formattedMemoryUsed = computed(() => formatBytesSplit(totalMemory.value.used, appStore.byteDecimals))
const formattedMemoryTotal = computed(() => formatBytesSplit(totalMemory.value.total, appStore.byteDecimals))
const formattedDiskUsed = computed(() => formatBytesSplit(totalDisk.value.used, appStore.byteDecimals))
const formattedDiskTotal = computed(() => formatBytesSplit(totalDisk.value.total, appStore.byteDecimals))

const remainingValueCNY = computed(() => {
  return financeHelper.calculateTotalRemainingValueCNY(remainingValueNodes.value, exchangeRates.value, excludeFreeNodes.value, nodesStore.pingNow)
})
const targetExchangeRate = computed(() => exchangeRates.value[exchangeRateBaseCurrency.value] || 1)
const remainingValue = computed(() => {
  return remainingValueCNY.value * targetExchangeRate.value
})
const formattedRemainingValue = computed(() => {
  return financeHelper.formatFinanceAmount(remainingValue.value, exchangeRateBaseCurrency.value)
})
const totalValueCNY = computed(() => {
  return financeHelper.calculateTotalValueCNY(financeNodes.value, exchangeRates.value, excludeFreeNodes.value)
})
const totalValue = computed(() => {
  return totalValueCNY.value * targetExchangeRate.value
})
const formattedTotalValue = computed(() => {
  return financeHelper.formatFinanceAmount(totalValue.value, exchangeRateBaseCurrency.value)
})
const monthlyAverageCostCNY = computed(() => {
  return financeHelper.calculateTotalMonthlyAverageCostCNY(financeNodes.value, exchangeRates.value, excludeFreeNodes.value)
})
const monthlyAverageCost = computed(() => {
  return monthlyAverageCostCNY.value * targetExchangeRate.value
})
const formattedMonthlyAverageCost = computed(() => {
  return financeHelper.formatFinanceAmount(monthlyAverageCost.value, exchangeRateBaseCurrency.value)
})
const financeSummaryItems = computed(() => [
  {
    label: '总价值',
    value: formattedTotalValue.value.value,
    symbol: formattedTotalValue.value.symbol,
  },
  {
    label: '月均支出',
    value: formattedMonthlyAverageCost.value.value,
    symbol: formattedMonthlyAverageCost.value.symbol,
  },
  ...(remainingValueNodes.value.length > 0
    ? [
        {
          label: '剩余价值',
          value: formattedRemainingValue.value.value,
          symbol: formattedRemainingValue.value.symbol,
        },
      ]
    : []),
])
const financeHeadline = computed(() => {
  const headline = remainingValueNodes.value.length
    ? formattedRemainingValue.value
    : formattedMonthlyAverageCost.value
  return {
    ...headline,
    symbol: getCurrencyOptionSymbol(exchangeRateBaseCurrency.value),
  }
})
const exchangeRateRows = computed(() => financeRateCurrencies.map((currency) => {
  const baseRate = exchangeRates.value[exchangeRateBaseCurrency.value] || 1
  const targetRate = exchangeRates.value[currency] || 1
  const rate = targetRate / baseRate

  return {
    currency,
    targetSymbol: getCurrencyOptionSymbol(currency),
    rate: new Intl.NumberFormat('zh-CN', {
      maximumFractionDigits: 6,
      minimumFractionDigits: 6,
    }).format(rate),
  }
}))
const showEarth = computed(() => appStore.earthViewMode === 'earth' || appStore.earthViewMode === 'earth-stop')
const showMaps = computed(() => appStore.earthViewMode === 'maps')
const showVisualPanel = computed(() => showEarth.value || showMaps.value)
const visibleCardCount = computed(() => 4 + (financeNodes.value.length ? 1 : 0) + (trafficNodes.value.length ? 1 : 0))
const wrapperClass = computed(() => showVisualPanel.value
  ? 'p-4 grid grid-cols-12 grid-rows-1 gap-2 h-auto md:h-58'
  : 'p-4 grid grid-cols-1 gap-2 h-auto')
const cardGridClass = computed(() => {
  if (showVisualPanel.value) {
    const colsClass = visibleCardCount.value <= 4
      ? 'grid-cols-2'
      : 'grid-cols-3'
    return `h-42 -mt-42 md:mt-0 col-span-12 row-start-3 z-9 md:h-auto md:col-span-6 md:row-start-1 grid ${colsClass} grid-rows-2 grid-flow-col gap-2`
  }
  const desktopCols = visibleCardCount.value === 6
    ? 'sm:grid-cols-3 lg:grid-cols-6'
    : visibleCardCount.value === 5
      ? 'sm:grid-cols-3 lg:grid-cols-5'
      : 'sm:grid-cols-2 lg:grid-cols-4'
  return `col-span-1 grid grid-cols-2 ${desktopCols} gap-2`
})
const cardSizingClass = computed(() => showVisualPanel.value ? '' : 'min-h-18 md:min-h-24')
const metricValueSizeClass = computed(() => showVisualPanel.value
  ? 'text-base md:text-2xl'
  : 'text-base sm:text-xl xl:text-2xl')
const financePopoverPositionClass = computed(() => {
  if (showVisualPanel.value)
    return 'left-1/2 -translate-x-1/2'
  // cards 模式下第 3 张财务卡在 2 列时居左、3 列时居右、宽屏 5-6 列时居中。
  return 'left-0 translate-x-0 sm:left-auto sm:right-0 lg:left-1/2 lg:right-auto lg:-translate-x-1/2'
})

onMounted(async () => {
  exchangeRateBaseCurrency.value = financeHelper.getStoredFinanceCurrency()
  excludeFreeNodes.value = financeHelper.shouldExcludeFreeNodes()

  const { rates } = await financeHelper.getDailyExchangeRates()
  exchangeRates.value = rates
})
</script>

<template>
  <div :class="wrapperClass">
    <NodeEarthGlobe v-if="showEarth" :nodes="globeNodes" class="col-span-12 col-start-1 md:col-span-6 md:col-start-7" />
    <NodeEarthMaps v-else-if="showMaps" :nodes="globeNodes" class="col-span-12 col-start-1 md:col-span-6 md:col-start-7" />

    <div :class="cardGridClass">
      <CardX
        hoverable
        class="group h-full border-none rounded-md transition-all"
        :class="[
          pickSurfaceClass('bg-background/60 hover:bg-background', 'bg-background/50 hover:bg-background backdrop-blur-xs'),
          cardSizingClass,
        ]"
        content-class="h-full !p-3"
      >
        <div class="flex h-full flex-col justify-between gap-1">
          <div class="flex items-start justify-between">
            <span class="text-xs font-medium tracking-wider text-muted-foreground">内存用量</span>
            <Icon
              icon="icon-park-outline:memory" :width="20" :height="20"
              class="text-slate-500/20 group-hover:text-slate-500 transition-colors"
            />
          </div>
          <Transition v-bind="metricSwitchTransitionProps">
            <div
              :key="`memory-${summaryTransitionKey}`" class="flex items-baseline gap-1 min-w-0 tabular-nums"
              :style="getMetricSwitchStyle(0)"
            >
              <span class="shrink-0 font-bold leading-none tracking-tight" :class="metricValueSizeClass">
                {{ formattedMemoryUsed.value }}
              </span>
              <span class="text-[11px] md:text-xs font-medium text-muted-foreground truncate">
                {{ formattedMemoryUsed.unit }} / {{ formattedMemoryTotal.value }} {{ formattedMemoryTotal.unit }}
              </span>
            </div>
          </Transition>
        </div>
      </CardX>
      <CardX
        hoverable
        class="group h-full border-none rounded-md transition-all"
        :class="[
          pickSurfaceClass('bg-background/60 hover:bg-background', 'bg-background/50 hover:bg-background backdrop-blur-xs'),
          cardSizingClass,
        ]"
        content-class="h-full !p-3"
      >
        <div class="flex h-full flex-col justify-between gap-1">
          <div class="flex items-start justify-between">
            <span class="text-xs font-medium tracking-wider text-muted-foreground">硬盘用量</span>
            <Icon
              icon="tabler:server-2" :width="20" :height="20"
              class="text-slate-500/20 group-hover:text-slate-500 transition-colors"
            />
          </div>
          <Transition v-bind="metricSwitchTransitionProps">
            <div
              :key="`disk-${summaryTransitionKey}`" class="flex items-baseline gap-1 min-w-0 tabular-nums"
              :style="getMetricSwitchStyle(1)"
            >
              <span class="shrink-0 font-bold leading-none tracking-tight" :class="metricValueSizeClass">{{ formattedDiskUsed.value
              }}</span>
              <span class="text-[11px] md:text-xs font-medium text-muted-foreground truncate">
                {{ formattedDiskUsed.unit }} / {{ formattedDiskTotal.value }} {{ formattedDiskTotal.unit }}
              </span>
            </div>
          </Transition>
        </div>
      </CardX>
      <div
        v-if="financeNodes.length"
        ref="financeWrapperRef"
        class="relative w-full h-full"
        :class="cardSizingClass"
      >
        <CardX
          :id="financeTriggerId" role="button" tabindex="0" :aria-expanded="openFinanceCard" :aria-controls="financePanelId" aria-label="查看财务汇总"
          hoverable
          class="group h-full border-none rounded-md transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          :class="pickSurfaceClass('bg-background/60 hover:bg-background', 'bg-background/50 hover:bg-background backdrop-blur-xs')"
          content-class="h-full !p-3" @click="openFinanceCard = !openFinanceCard"
          @keydown.enter.prevent="openFinanceCard = !openFinanceCard" @keydown.space.prevent="openFinanceCard = !openFinanceCard"
        >
          <div class="flex h-full flex-col justify-between gap-1">
            <div class="flex items-start justify-between">
              <span class="text-xs font-medium tracking-wider text-muted-foreground">{{ remainingValueNodes.length ? '剩余价值' : '月均支出' }}</span>
              <Icon
                icon="tabler:cash" :width="20" :height="20"
                class="text-slate-500/20 group-hover:text-slate-500 transition-colors"
              />
            </div>
            <Transition v-bind="metricSwitchTransitionProps">
              <div
                :key="`remaining-value-${summaryTransitionKey}`" class="flex items-baseline gap-1 min-w-0 tabular-nums"
                :style="getMetricSwitchStyle(2)"
              >
                <span class="truncate font-bold leading-none tracking-tight" :class="metricValueSizeClass">
                  {{ financeHeadline.symbol }}{{ financeHeadline.value }}
                </span>
                <span class="block shrink-0 text-[11px] md:text-xs font-medium text-muted-foreground">
                  {{ financeHeadline.currency }}
                </span>
              </div>
            </Transition>
          </div>
        </CardX>
        <CardX
          :id="financePanelId" :inert="!openFinanceCard" :aria-hidden="!openFinanceCard"
          hoverable
          class="absolute top-0 z-20 min-h-42 w-[min(calc(100vw-2rem),22rem)] -translate-y-[25%] rounded-md border-none shadow-[0_0_20px,0_0_0_1px] shadow-emerald-600/10 transition-all"
          :class="[
            pickSurfaceClass('bg-background', 'bg-background/85 backdrop-blur-xl'),
            financePopoverPositionClass,
            openFinanceCard ? 'opacity-100 scale-100 -translate-y-[5%]' : 'opacity-0 pointer-events-none scale-50',
          ]"
          content-class="flex flex-1 flex-col !p-4"
        >
          <div class="flex flex-1 min-w-0 flex-col gap-3 overflow-hidden">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1 grid grid-cols-3 gap-1.5">
                <div v-for="(item, index) in financeSummaryItems" :key="item.label" class="min-w-0">
                  <div class="flex mb-1.5 items-center text-xs font-medium text-muted-foreground">
                    {{ item.label }}
                  </div>
                  <Transition v-bind="metricSwitchTransitionProps">
                    <div
                      :key="`remaining-value-${summaryTransitionKey}-${exchangeRateBaseCurrency}`" class="flex min-w-0 items-baseline truncate tabular-nums"
                      :style="getMetricSwitchStyle(index)"
                    >
                      <span class="shrink-0 text-xs mr-0.5 font-semibold leading-none text-muted-foreground">
                        {{ item.symbol }}
                      </span>
                      <span class="truncate text-sm md:text-lg font-bold leading-none tracking-tight">
                        {{ item.value }}
                      </span>
                    </div>
                  </Transition>
                </div>
              </div>
              <Button
                type="button" variant="ghost" size="icon-xs" aria-label="关闭财务汇总"
                class="-mr-1 -mt-1 shrink-0 text-muted-foreground hover:text-foreground"
                @click="closeFinanceCard"
              >
                <Icon icon="lucide:x" :width="14" :height="14" />
              </Button>
            </div>
            <div class="flex flex-col flex-1">
              <div class="flex mb-1.5 items-center justify-between gap-2">
                <div class="flex items-center gap-1 text-xs font-medium tracking-wider text-muted-foreground">
                  今日汇率
                </div>
                <DropdownMenuRoot v-model:open="currencyMenuOpen" :modal="false">
                  <DropdownMenuTrigger as-child>
                    <button
                      type="button"
                      class="inline-flex h-6 shrink-0 cursor-pointer items-center rounded-md border border-border/70 bg-background/70 px-2 text-[11px] leading-none font-medium text-foreground/85 shadow-2xs outline-none transition-colors hover:border-emerald-500/40 hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:border-emerald-500/45 data-[state=open]:text-foreground dark:bg-white/[0.05] dark:hover:bg-white/[0.1]"
                      :aria-label="`切换汇率基准币种，当前 ${exchangeRateBaseCurrency}`"
                    >
                      <span class="whitespace-nowrap tabular-nums"><span class="mr-1 text-[10px] text-muted-foreground">{{ currentCurrencySymbol }}</span>{{ exchangeRateBaseCurrency }}<Icon :icon="currencyMenuOpen ? 'tabler:chevron-up' : 'tabler:chevron-down'" class="inline-icon ml-1 text-muted-foreground" aria-hidden="true" /></span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuPortal>
                    <DropdownMenuContent
                      data-finance-currency-menu
                      align="end"
                      :side-offset="4"
                      :collision-padding="8"
                      class="z-50 min-w-32 overflow-hidden rounded-md border border-border/80 p-1 text-xs text-popover-foreground shadow-md"
                      :class="[
                        pickSurfaceClass('bg-popover', 'bg-popover/90 backdrop-blur-xl'),
                        !appStore.disablePageAnimation && 'motion-safe:data-[state=open]:animate-in motion-safe:data-[state=closed]:animate-out motion-safe:data-[state=closed]:fade-out-0 motion-safe:data-[state=open]:fade-in-0 motion-safe:data-[state=closed]:zoom-out-95 motion-safe:data-[state=open]:zoom-in-95',
                      ]"
                    >
                      <DropdownMenuRadioGroup
                        :model-value="exchangeRateBaseCurrency"
                        @update:model-value="setExchangeRateBaseCurrency"
                      >
                        <DropdownMenuRadioItem
                          v-for="currency in financeRateCurrencies" :key="currency"
                          :value="currency"
                          :text-value="currency"
                          class="flex cursor-pointer items-center justify-between gap-3 rounded px-2 py-1.5 outline-none tabular-nums data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                          :class="currency === exchangeRateBaseCurrency && 'bg-accent font-medium'"
                        >
                          <span class="flex items-center gap-1.5">
                            <span class="inline-block w-7 text-[10.5px] text-muted-foreground">{{ getCurrencyOptionSymbol(currency) }}</span>
                            <span>{{ currency }}</span>
                          </span>
                          <DropdownMenuItemIndicator class="inline-flex items-center">
                            <Icon
                              icon="tabler:check"
                              class="size-3.5 text-emerald-600 dark:text-emerald-400"
                              aria-hidden="true"
                            />
                          </DropdownMenuItemIndicator>
                        </DropdownMenuRadioItem>
                      </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                  </DropdownMenuPortal>
                </DropdownMenuRoot>
              </div>
              <div class="grid grid-cols-2 gap-y-1 gap-x-4 tabular-nums">
                <div
                  v-for="(row, index) in exchangeRateRows" :key="row.currency"
                  class="text-[11px] flex items-center"
                >
                  <Transition v-bind="metricSwitchTransitionProps">
                    <div :key="`remaining-value-${exchangeRateBaseCurrency}`" class="flex-1 flex justify-between" :style="getMetricSwitchStyle(index)">
                      <span class="text-muted-foreground">
                        {{ row.currency }}
                      </span>
                      <span>
                        {{ row.targetSymbol }}{{ row.rate }}
                      </span>
                    </div>
                  </Transition>
                </div>
              </div>
            </div>
          </div>
        </CardX>
      </div>
      <CardX
        v-if="trafficNodes.length"
        hoverable
        class="group h-full border-none rounded-md transition-all"
        :class="[
          pickSurfaceClass('bg-background/60 hover:bg-background', 'bg-background/50 hover:bg-background backdrop-blur-xs'),
          cardSizingClass,
        ]"
        content-class="h-full !p-3"
      >
        <div class="flex h-full flex-col justify-between gap-1">
          <div class="flex items-start justify-between">
            <span class="text-xs font-medium tracking-wider text-muted-foreground">累计流量</span>
            <Icon
              icon="tabler:download" :width="20" :height="20"
              class="text-slate-500/20 group-hover:text-slate-500 transition-colors"
            />
          </div>
          <DataTooltip
            as="span" placement="top"
            :content="`↑ ${formattedTrafficUp.value} ${formattedTrafficUp.unit}\n↓ ${formattedTrafficDown.value} ${formattedTrafficDown.unit}`"
            class="min-w-0" content-class="whitespace-pre px-2 py-1 left-0 -translate-x-0 leading-normal tabular-nums"
          >
            <Transition v-bind="metricSwitchTransitionProps">
              <div
                :key="`traffic-${summaryTransitionKey}`" class="flex min-w-0 items-baseline gap-1 tabular-nums"
                :style="getMetricSwitchStyle(3)"
              >
                <span class="truncate font-bold leading-none tracking-tight" :class="metricValueSizeClass">
                  {{ totalTrafficTooltip.value }}
                </span>
                <span class="shrink-0 text-[11px] md:text-xs font-medium text-muted-foreground">
                  {{ totalTrafficTooltip.unit }}
                </span>
              </div>
            </Transition>
          </DataTooltip>
        </div>
      </CardX>

      <CardX
        hoverable
        class="group h-full border-none rounded-md transition-all"
        :class="[
          pickSurfaceClass('bg-background/60 hover:bg-background', 'bg-background/50 hover:bg-background backdrop-blur-xs'),
          cardSizingClass,
        ]"
        content-class="h-full !p-3"
      >
        <div class="flex h-full flex-col justify-between gap-1">
          <div class="flex items-start justify-between">
            <span class="text-xs font-medium tracking-wider text-muted-foreground">实时上行</span>
            <Icon
              icon="tabler:chevrons-up" :width="20" :height="20"
              class="text-slate-500/20 group-hover:text-slate-500 transition-colors"
            />
          </div>
          <Transition v-bind="metricSwitchTransitionProps">
            <div
              :key="`speed-up-${summaryTransitionKey}`" class="flex min-w-0 items-baseline gap-1 tabular-nums"
              :style="getMetricSwitchStyle(4)"
            >
              <span class="truncate font-bold leading-none tracking-tight" :class="metricValueSizeClass">{{ formattedSpeedUp.value
              }}</span>
              <span class="shrink-0 text-[11px] md:text-xs font-medium text-muted-foreground">{{ formattedSpeedUp.unit }}</span>
            </div>
          </Transition>
        </div>
      </CardX>
      <CardX
        hoverable
        class="group h-full border-none rounded-md transition-all"
        :class="[
          pickSurfaceClass('bg-background/60 hover:bg-background', 'bg-background/50 hover:bg-background backdrop-blur-xs'),
          cardSizingClass,
        ]"
        content-class="h-full !p-3"
      >
        <div class="flex h-full flex-col justify-between gap-1">
          <div class="flex items-start justify-between">
            <span class="text-xs font-medium tracking-wider text-muted-foreground">实时下行</span>
            <Icon
              icon="tabler:chevrons-down" :width="20" :height="20"
              class="text-slate-500/20 group-hover:text-slate-500 transition-colors"
            />
          </div>
          <Transition v-bind="metricSwitchTransitionProps">
            <div
              :key="`speed-down-${summaryTransitionKey}`" class="flex min-w-0 items-baseline gap-1 tabular-nums"
              :style="getMetricSwitchStyle(5)"
            >
              <span class="truncate font-bold leading-none tracking-tight" :class="metricValueSizeClass">
                {{ formattedSpeedDown.value }}
              </span>
              <span class="shrink-0 text-[11px] md:text-xs font-medium text-muted-foreground">{{ formattedSpeedDown.unit
              }}</span>
            </div>
          </Transition>
        </div>
      </CardX>
    </div>
  </div>
</template>

<style scoped>
.metric-switch-enter-active,
.metric-switch-leave-active {
  transition:
    opacity 160ms ease,
    transform 180ms cubic-bezier(0.22, 1, 0.36, 1),
    filter 180ms ease;
}

.metric-switch-enter-active {
  transition-delay: var(--metric-switch-delay, 0ms);
}

.metric-switch-enter-from {
  opacity: 0;
  transform: translateY(6px);
  filter: blur(3px);
}

.metric-switch-leave-to {
  opacity: 0;
  transform: translateY(-4px);
  filter: blur(2px);
}

@media (prefers-reduced-motion: reduce) {
  .metric-switch-enter-active,
  .metric-switch-leave-active {
    transition: none;
    transition-delay: 0ms;
  }

  .metric-switch-enter-from,
  .metric-switch-leave-to {
    opacity: 1;
    transform: none;
    filter: none;
  }
}
</style>
