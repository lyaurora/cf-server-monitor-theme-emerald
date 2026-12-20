<script setup lang="ts">
import type { NodeData } from '@/stores/nodes'
import { Icon } from '@iconify/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import NodePingRow from '@/components/NodePingRow.vue'
import { Badge } from '@/components/ui/badge'
import { CardX } from '@/components/ui/card-x'
import { DataTooltip } from '@/components/ui/data-tooltip'
import { ProgressThin } from '@/components/ui/progress-thin'
import { useBackgroundSurface } from '@/composables/useBackgroundSurface'
import { useAppStore } from '@/stores/app'
import { useNodesStore } from '@/stores/nodes'
import { getApiAssetUrl, resolvePingLines } from '@/utils/api'
import { formatBytesPerSecondWithConfig, formatBytesWithConfig, formatDateTime, formatUptimeWithFormat, getStatus } from '@/utils/helper'
import { formatOfflineTime, getCustomTags, getRemainingTimeTagClass, getTrafficLevel, getTrafficUsed, getTrafficUsedPercentage, hasConfiguredPrice, hasRegion, showTrafficProgress } from '@/utils/nodeHelper'
import { getOSImage, getOSName, OS_ICON_DARK_CLASS } from '@/utils/osImageHelper'
import { getRegionCode, getRegionDisplayName } from '@/utils/regionHelper'
import { formatPriceWithCycle, getExpireStatus, getExpireText } from '@/utils/tagHelper'

const props = defineProps<{ node: NodeData }>()

const emit = defineEmits<{
  click: []
  pingClick: [node: NodeData]
}>()

const appStore = useAppStore()
const nodesStore = useNodesStore()
const { pickSurfaceClass } = useBackgroundSurface()

const formatBytes = (bytes: number) => formatBytesWithConfig(bytes, appStore.byteDecimals)
const formatBytesPerSecond = (bytes: number) => formatBytesPerSecondWithConfig(bytes, appStore.byteDecimals)
const formatUptime = (seconds: number) => formatUptimeWithFormat(seconds, 'hour')
const offlineTime = computed(() => formatOfflineTime(props.node))
const expiredDate = computed(() => {
  if (!props.node.expired_at)
    return ''
  const formatted = formatDateTime(props.node.expired_at, 'YYYY-MM-DD')
  return formatted === '-'
    ? ''
    : formatted
})

const cpuStatus = computed(() => getStatus(props.node.cpu ?? 0))
const cpuCores = computed(() => {
  const cores = Number(props.node.cpu_cores)
  return Number.isFinite(cores) && cores > 0
    ? Math.round(cores)
    : 0
})
const memPercentage = computed(() => (props.node.ram ?? 0) / (props.node.mem_total || 1) * 100)
const memStatus = computed(() => getStatus(memPercentage.value))
const diskPercentage = computed(() => (props.node.disk ?? 0) / (props.node.disk_total || 1) * 100)
const diskStatus = computed(() => getStatus(diskPercentage.value))

const trafficUsedPercentage = computed(() => getTrafficUsedPercentage(props.node))
const trafficStatus = computed(() => getTrafficLevel(trafficUsedPercentage.value))
const trafficUsed = computed(() => getTrafficUsed(props.node))
const remainingTimeTagClass = computed(() => getRemainingTimeTagClass(props.node, nodesStore.pingNow.getTime()))
const customTags = computed(() => getCustomTags(props.node))

const pingLines = computed(() => resolvePingLines(Object.keys(props.node.ping ?? {}), appStore.publicSettings?.themeSettings.pingLinesByNode[props.node.uuid]))
const expiryText = computed(() => {
  if (!props.node.expired_at)
    return '--'
  const expiresAt = new Date(props.node.expired_at).getTime()
  if (!Number.isFinite(expiresAt))
    return '--'
  const now = nodesStore.pingNow.getTime()
  if (expiresAt <= now) {
    return appStore.lang === 'zh-CN'
      ? '已过期'
      : 'Expired'
  }
  const status = getExpireStatus(props.node.expired_at, now)
  const text = getExpireText(props.node.expired_at, appStore.lang, now)
  if (status === 'expired' || status === 'long_term' || expiresAt - now < 86_400_000)
    return text
  return appStore.lang === 'zh-CN'
    ? `剩余 ${text}`
    : `${text} left`
})
const planText = computed(() => hasConfiguredPrice(props.node)
  ? formatPriceWithCycle(props.node.price, props.node.billing_cycle, props.node.currency, appStore.lang)
  : '--')

const showTrafficCol = computed(() => props.node.showTraffic !== false)
const showFinanceCol = computed(() => props.node.showPrice !== false || props.node.showExpire !== false)
const middleStatsGridClass = computed(() => {
  const cols = 1 + (showTrafficCol.value ? 1 : 0) + (showFinanceCol.value ? 1 : 0)
  if (cols === 3)
    return 'grid-cols-3'
  if (cols === 2)
    return 'grid-cols-2'
  return 'grid-cols-1'
})

function openPingDialog() {
  emit('pingClick', props.node)
}
</script>

<template>
  <CardX
    hoverable
    class="node-card h-full w-full cursor-pointer border-none shadow-[0_0_0_1px] shadow-transparent transition-all duration-200 rounded-md bg-background/60 hover:bg-background hover:shadow-emerald-600/10 hover:shadow-[0_0_20px,0_0_0_1px] hover:-translate-y-0.5 hover:z-1"
    :class="[pickSurfaceClass('', 'backdrop-blur-sm'), !props.node.online && 'shadow-[0_0_0_1px] !shadow-red-600/20']"
    @click="emit('click')"
  >
    <template #header>
      <div class="flex gap-2 min-w-0 items-center">
        <div class="size-2 rounded-full relative" :class="[props.node.online ? 'bg-emerald-600' : 'bg-red-600']">
          <div
            v-if="!appStore.disablePageAnimation"
            class="animate-ping absolute inset-0 rounded-full opacity-50"
            :class="[props.node.online ? 'bg-emerald-600' : 'bg-red-600']"
          />
        </div>
        <RouterLink
          :to="{ name: 'instance-detail', params: { id: node.uuid } }"
          class="text-base font-bold flex-1 min-w-0 truncate rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          :aria-label="`${node.name}，${node.online ? '在线' : '离线'}，查看详情`" @click.stop
        >
          {{ props.node.name }}
        </RouterLink>
      </div>
    </template>

    <template #header-extra>
      <div class="flex gap-2 items-center">
        <img :src="getOSImage(props.node.os)" :alt="getOSName(props.node.os)" class="size-4" :class="OS_ICON_DARK_CLASS">
        <img
          v-if="hasRegion(props.node.region)" :src="getApiAssetUrl(`flags/${getRegionCode(props.node.region).toLowerCase()}.svg`)"
          :alt="getRegionDisplayName(props.node.region)" class="size-5 shrink-0 rounded-sm drop-shadow-[0_0_2px_rgba(0,0,0,0.1)]"
        >
      </div>
    </template>

    <template #default>
      <div class="flex flex-col gap-3">
        <div class="gap-x-3 gap-y-1 grid grid-cols-2 tabular-nums" :class="!props.node.online && 'opacity-50'">
          <!-- CPU -->
          <div class="flex flex-col gap-1">
            <div class="w-full text-xs flex flex-row items-center justify-between gap-1">
              <span class="min-w-0 truncate text-muted-foreground">
                CPU<template v-if="cpuCores > 0"><span class="mx-0.5" aria-hidden="true">·</span>{{ cpuCores }}核</template>
              </span>
              <span class="shrink-0">{{ (props.node.cpu ?? 0).toFixed(1) }}%</span>
            </div>
            <ProgressThin :percentage="props.node.cpu ?? 0" :status="cpuStatus" :height="4" />
            <div class="text-[11px] text-muted-foreground truncate">
              {{ (props.node.load ?? 0).toFixed(2) }}, {{ (props.node.load5 ?? 0).toFixed(2) }}, {{
                (props.node.load15 ?? 0).toFixed(2) }}
            </div>
          </div>

          <!-- 内存 -->
          <div class="flex flex-col gap-1">
            <div class="w-full text-xs flex flex-row justify-between">
              <span class="text-muted-foreground">
                内存
              </span>
              <span>{{ memPercentage.toFixed(1) }}%</span>
            </div>
            <ProgressThin :percentage="memPercentage" :status="memStatus" :height="4" />
            <DataTooltip placement="top" class="block" :disabled="props.node.swap_total == null || props.node.swap_total <= 0">
              <div class="text-[11px] text-muted-foreground truncate">
                {{ formatBytes(props.node.ram ?? 0) }} / {{ formatBytes(props.node.mem_total ?? 0) }}
              </div>
              <template #content>
                <div class="flex items-center justify-between gap-3 whitespace-nowrap tabular-nums">
                  <span class="text-background/70">Swap</span>
                  <span>{{ formatBytes(props.node.swap ?? 0) }} / {{ formatBytes(props.node.swap_total ?? 0) }}</span>
                </div>
              </template>
            </DataTooltip>
          </div>

          <!-- 硬盘 -->
          <div class="flex flex-col gap-1">
            <div class="w-full text-xs flex flex-row justify-between">
              <span class="text-muted-foreground">
                硬盘
              </span>
              <span>{{ diskPercentage.toFixed(1) }}%</span>
            </div>
            <ProgressThin :percentage="diskPercentage" :status="diskStatus" :height="4" />
            <div class="text-[11px] text-muted-foreground truncate">
              {{ formatBytes(props.node.disk ?? 0) }} / {{ formatBytes(props.node.disk_total ?? 0) }}
            </div>
          </div>

          <!-- 流量进度条 -->
          <div v-if="node.showTraffic !== false" class="flex flex-col gap-1">
            <div class="w-full text-xs flex flex-row justify-between">
              <span class="text-muted-foreground">
                流量
              </span>
              <span :class="!showTrafficProgress(node) && 'text-muted-foreground'">{{ showTrafficProgress(node) ? `${trafficUsedPercentage.toFixed(1)}%` : '∞' }}</span>
            </div>
            <ProgressThin :percentage="trafficUsedPercentage" :status="trafficStatus" :height="4" />
            <DataTooltip placement="top" class="block">
              <div class="text-[11px] text-muted-foreground truncate">
                {{ formatBytes(trafficUsed) }} /
                <template v-if="showTrafficProgress(node)">
                  {{ formatBytes(props.node.traffic_limit) }}
                </template>
                <template v-else>
                  ∞
                </template>
              </div>
              <template #content>
                <div class="flex items-center justify-between gap-3 whitespace-nowrap tabular-nums">
                  <div class="text-[11px] leading-4 flex flex-col">
                    <div>
                      <Icon icon="tabler:chevron-up" class="inline-icon mr-1" />{{ formatBytes(props.node.net_monthly_up ?? 0) }}
                    </div>
                    <div>
                      <Icon icon="tabler:chevron-down" class="inline-icon mr-1" />{{ formatBytes(props.node.net_monthly_down ?? 0) }}
                    </div>
                  </div>
                </div>
              </template>
            </DataTooltip>
          </div>
        </div>
        <div class="relative text-[11px] text-muted-foreground">
          <div
            v-if="!props.node.online"
            class="absolute inset-0 z-2 flex flex-col items-center justify-center space-y-1"
          >
            <span class="text-sm text-red-600 dark:text-red-400">离线</span>
            <div>{{ offlineTime }}</div>
          </div>
          <div
            class="flex flex-col gap-y-2"
            :class="[!props.node.online && 'blur-xs opacity-60 pointer-events-none']"
            :aria-hidden="props.node.online ? undefined : 'true'"
            :inert="!props.node.online || undefined"
          >
            <!-- Glassmorphism 的三列双行结构，沿用 Emerald 的格式化与配色。 -->
            <div class="grid gap-2 leading-4 tabular-nums" :class="middleStatsGridClass">
              <div class="flex min-w-0 flex-col gap-1">
                <div class="truncate text-green-600 dark:text-green-400">
                  <Icon icon="tabler:chevron-up" class="inline-icon mr-1" />{{ formatBytesPerSecond(props.node.net_out ?? 0) }}
                </div>
                <div class="truncate text-blue-600 dark:text-blue-400">
                  <Icon icon="tabler:chevron-down" class="inline-icon mr-1" />{{ formatBytesPerSecond(props.node.net_in ?? 0) }}
                </div>
              </div>
              <div v-if="node.showTraffic !== false" class="flex min-w-0 flex-col gap-1">
                <div class="truncate">
                  <Icon icon="tabler:upload" class="inline-icon mr-1" />{{ formatBytes(props.node.net_total_up ?? 0) }}
                </div>
                <div class="truncate">
                  <Icon icon="tabler:download" class="inline-icon mr-1" />{{ formatBytes(props.node.net_total_down ?? 0) }}
                </div>
              </div>
              <div v-if="node.showPrice !== false || node.showExpire !== false" class="flex min-w-0 flex-col gap-1">
                <DataTooltip v-if="node.showExpire !== false" placement="top" :content="expiredDate" :disabled="!expiredDate" class="block min-w-0" content-class="whitespace-nowrap">
                  <div class="truncate" :class="remainingTimeTagClass">
                    <Icon icon="tabler:calendar-stats" class="inline-icon mr-1" />{{ expiryText }}
                  </div>
                </DataTooltip>
                <div v-if="node.showPrice !== false" class="truncate">
                  <Icon icon="tabler:coins" class="inline-icon mr-1" />{{ planText }}
                </div>
              </div>
            </div>
            <div class="flex items-center justify-between tabular-nums">
              <span class="truncate">
                在线
              </span>
              <div class="border-t-2 border-dotted border-gray-500/10 mx-2 flex-1" />
              <span class="truncate">
                {{ props.node.uptime > 0 ? formatUptime(props.node.uptime) : '--' }}
              </span>
            </div>
            <div class="-mt-1 grid grid-cols-2 gap-x-3 tabular-nums">
              <div class="flex min-w-0 items-center justify-between">
                <span class="truncate">TCP</span>
                <div class="border-t-2 border-dotted border-gray-500/10 mx-2 flex-1" />
                <span class="truncate font-medium text-green-600 dark:text-green-400">{{ props.node.connections }}</span>
              </div>
              <div class="flex min-w-0 items-center justify-between">
                <span class="truncate">UDP</span>
                <div class="border-t-2 border-dotted border-gray-500/10 mx-2 flex-1" />
                <span class="truncate font-medium text-blue-600 dark:text-blue-400">{{ props.node.connections_udp }}</span>
              </div>
            </div>
            <div v-if="nodesStore.showThreeNetDetails" class="flex flex-col gap-2">
              <!-- History reacts to its own store; CPU/traffic updates need not redraw these rows. -->
              <NodePingRow
                v-for="(line, index) in pingLines" :key="line"
                v-memo="[props.node.uuid, props.node.ping, pingLines.join(',')]"
                :node="props.node" :line-key="line" :index="index" :lines="pingLines"
                @ping-click="openPingDialog"
              />
              <span v-if="!pingLines.length">N/A</span>
            </div>
          </div>
        </div>
        <div v-if="customTags.length > 0" class="flex shrink-0 flex-wrap gap-1 items-center">
          <Badge
            v-for="(tag, index) in customTags" :key="index" variant="outline"
            class="!text-[11px] rounded text-muted-foreground border-muted-foreground/10 px-1.5"
          >
            {{ tag }}
          </Badge>
        </div>
      </div>
    </template>
  </CardX>
</template>

<style scoped>
.node-card {
  position: relative;
}

@media (prefers-reduced-motion: reduce) {
  .animate-ping {
    animation: none;
  }
}
</style>
