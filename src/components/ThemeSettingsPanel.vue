<script setup lang="ts">
import type { SettingsSectionId, SettingsSectionMeta, ThemeSettingsFormValues } from '@/components/theme-settings'
import { Icon } from '@iconify/vue'
import {
  DialogContent,
  DialogDescription,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import {
  SETTINGS_SECTIONS,
  ThemeSettingsSectionContent,
} from '@/components/theme-settings'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/stores/app'
import { extractEditableThemeSettings } from '@/utils/api'
import { message } from '@/utils/message'

const appStore = useAppStore()
const headerPatternId = useId()
const panelIdPrefix = useId()

const activeSection = ref<SettingsSectionId>('appearance')
const peeking = ref(false)
const confirmDiscardOpen = ref(false)
const copiedJsonFeedback = ref(false)
const jsonSyncVersion = ref(0)
const scrollBodyRef = ref<HTMLElement | null>(null)
const tabButtonRefs = ref<Array<HTMLButtonElement | null>>([])
let copiedFeedbackTimer: ReturnType<typeof setTimeout> | null = null

const formValues = computed<ThemeSettingsFormValues>(() => {
  return extractEditableThemeSettings(appStore.effectiveThemeSettings)
})

const dirtyKeySet = computed(() => new Set<string>(appStore.dirtySettingKeys))

const dirtySectionSet = computed(() => {
  const dirty = new Set<SettingsSectionId>()
  for (const section of SETTINGS_SECTIONS) {
    if (section.keys.some(key => dirtyKeySet.value.has(key)))
      dirty.add(section.id)
  }
  return dirty
})

const dirtyCount = computed(() => appStore.dirtySettingKeys.length)

const activeSectionMeta = computed<SettingsSectionMeta>(() => {
  return SETTINGS_SECTIONS.find(section => section.id === activeSection.value) ?? SETTINGS_SECTIONS[0]!
})

const exportJsonText = computed(() => {
  return appStore.exportSettingsJson()
})

const spinIconClass = computed(() => {
  return appStore.disablePageAnimation
    ? ''
    : 'animate-spin motion-reduce:animate-none'
})

const panelSurfaceClass = computed(() => {
  if (peeking.value) {
    return appStore.backgroundEnabled
      ? 'border-white/25 bg-background/78 shadow-[0_14px_36px_-10px_rgba(0,0,0,0.28),0_0_0_1px_rgba(16,185,129,0.16)] backdrop-blur-2xl backdrop-saturate-150 dark:border-white/12 dark:bg-background/74 dark:shadow-[0_14px_36px_-10px_rgba(0,0,0,0.48),0_0_0_1px_rgba(16,185,129,0.2)]'
      : 'border-emerald-600/15 bg-background/94 shadow-[0_14px_36px_-10px_rgba(0,0,0,0.16)] backdrop-blur-xl dark:border-white/12 dark:bg-background/92'
  }
  return appStore.backgroundEnabled
    ? 'border-black/[0.08] bg-background/82 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.24),0_0_0_1px_rgba(16,185,129,0.10),inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-2xl backdrop-saturate-150 dark:border-white/12 dark:bg-background/76 dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.48),0_0_0_1px_rgba(16,185,129,0.14),inset_0_1px_0_rgba(255,255,255,0.08)]'
    : 'border-emerald-600/15 bg-background/94 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.16),0_0_0_1px_rgba(16,185,129,0.08)] backdrop-blur-xl dark:border-white/12 dark:bg-background/92 dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.5),0_0_0_1px_rgba(16,185,129,0.14)]'
})

watch(
  () => appStore.settingsOpen,
  (open) => {
    peeking.value = false
    confirmDiscardOpen.value = false
    if (open) {
      jsonSyncVersion.value++
      if (scrollBodyRef.value)
        scrollBodyRef.value.scrollTop = 0
    }
  },
)

watch(
  () => appStore.hasUnsavedSettings,
  (dirty) => {
    if (!dirty)
      confirmDiscardOpen.value = false
  },
)

onBeforeUnmount(() => {
  if (copiedFeedbackTimer)
    clearTimeout(copiedFeedbackTimer)
})

function setTabButtonRef(el: unknown, index: number) {
  tabButtonRefs.value[index] = el instanceof HTMLButtonElement
    ? el
    : null
}

function selectSection(id: SettingsSectionId) {
  if (activeSection.value === id)
    return
  activeSection.value = id
  if (scrollBodyRef.value)
    scrollBodyRef.value.scrollTop = 0
}

function handleTabKeydown(event: KeyboardEvent, currentIndex: number) {
  const total = SETTINGS_SECTIONS.length
  let nextIndex = -1
  if (event.key === 'ArrowRight')
    nextIndex = (currentIndex + 1) % total
  else if (event.key === 'ArrowLeft')
    nextIndex = (currentIndex - 1 + total) % total
  else if (event.key === 'Home')
    nextIndex = 0
  else if (event.key === 'End')
    nextIndex = total - 1
  if (nextIndex < 0)
    return
  event.preventDefault()
  const target = SETTINGS_SECTIONS[nextIndex]
  if (target) {
    selectSection(target.id)
    tabButtonRefs.value[nextIndex]?.focus()
  }
}

function togglePeek() {
  peeking.value = !peeking.value
  if (peeking.value)
    confirmDiscardOpen.value = false
}

function requestClose() {
  if (appStore.savingThemeSettings)
    return
  if (appStore.hasUnsavedSettings) {
    peeking.value = false
    confirmDiscardOpen.value = true
    return
  }
  confirmDiscardOpen.value = false
  peeking.value = false
  appStore.closeSettings(true)
}

function confirmDiscardAndClose() {
  if (appStore.savingThemeSettings)
    return
  confirmDiscardOpen.value = false
  peeking.value = false
  appStore.closeSettings(true)
}

function handleOpenChange(open: boolean) {
  if (open) {
    appStore.openSettings()
    return
  }
  requestClose()
}

function handleInteractOutside(event: Event) {
  if (appStore.savingThemeSettings) {
    event.preventDefault()
    return
  }
  const target = event.target instanceof Element
    ? event.target
    : null
  if (target?.closest('[data-turnstile-overlay], [data-sonner-toaster], [data-testid="theme-settings-trigger"]')) {
    event.preventDefault()
    return
  }
  // 透视模式下允许用户自由滚动、点击页面与页脚进行实时核对，不自动关闭或展开面板。
  if (peeking.value) {
    event.preventDefault()
    return
  }
  if (appStore.hasUnsavedSettings) {
    event.preventDefault()
    confirmDiscardOpen.value = true
  }
}

function handleEscapeKeyDown(event: Event) {
  if (appStore.savingThemeSettings) {
    event.preventDefault()
    return
  }
  if (peeking.value) {
    event.preventDefault()
    peeking.value = false
    return
  }
  if (confirmDiscardOpen.value) {
    event.preventDefault()
    confirmDiscardOpen.value = false
    return
  }
  if (appStore.hasUnsavedSettings) {
    event.preventDefault()
    confirmDiscardOpen.value = true
  }
}

function handlePatch(patch: Partial<ThemeSettingsFormValues>) {
  confirmDiscardOpen.value = false
  appStore.updateSettingsDraft(patch)
}

function handleDiscard() {
  if (!appStore.hasUnsavedSettings || appStore.savingThemeSettings)
    return
  confirmDiscardOpen.value = false
  appStore.discardSettingsDraft()
  jsonSyncVersion.value++
  message.info('已还原未保存的修改')
}

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message
    ? err.message
    : fallback
}

async function handleSave() {
  if (!appStore.hasUnsavedSettings || appStore.savingThemeSettings)
    return
  confirmDiscardOpen.value = false
  try {
    await appStore.saveSettingsDraft()
    jsonSyncVersion.value++
    message.success('主题设置已保存')
  }
  catch (err) {
    message.error(getErrorMessage(err, '保存主题设置失败'))
  }
}

function handleClearLocalOverrides() {
  appStore.clearLocalVisitorOverrides()
  message.success('已清除本机访客主题与视图覆盖')
}

async function handleClearPingLines() {
  if (appStore.pingLineOverrideCount === 0 || appStore.savingThemeSettings)
    return
  try {
    await appStore.clearAllNodePingLines()
    message.success('已清空所有节点的自定义 Ping 线路')
  }
  catch (err) {
    message.error(getErrorMessage(err, '清空自定义线路失败'))
  }
}

async function copyText(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  const ok = document.execCommand('copy')
  document.body.removeChild(textarea)
  if (!ok)
    throw new Error('当前浏览器不支持自动复制')
}

async function handleCopyJson() {
  try {
    await copyText(appStore.exportSettingsJson())
    copiedJsonFeedback.value = true
    if (copiedFeedbackTimer)
      clearTimeout(copiedFeedbackTimer)
    copiedFeedbackTimer = setTimeout(() => {
      copiedJsonFeedback.value = false
      copiedFeedbackTimer = null
    }, 1800)
    message.success('主题配置 JSON 已复制到剪贴板')
  }
  catch (err) {
    copiedJsonFeedback.value = false
    message.error(getErrorMessage(err, '复制配置 JSON 失败'))
  }
}

function handleImportJson(raw: string) {
  if (appStore.savingThemeSettings)
    return
  try {
    confirmDiscardOpen.value = false
    appStore.importSettingsJson(raw)
    jsonSyncVersion.value++
    message.success('已导入配置到草稿，确认预览后点击保存生效')
  }
  catch (err) {
    message.error(getErrorMessage(err, '导入配置 JSON 失败'))
  }
}

function handleResetDefaults() {
  if (appStore.savingThemeSettings)
    return
  confirmDiscardOpen.value = false
  appStore.resetSettingsDraftToDefaults()
  jsonSyncVersion.value++
  message.info('已重置草稿为默认设置，点击保存后生效')
}
</script>

<template>
  <DialogRoot :open="appStore.settingsOpen" :modal="false" @update:open="handleOpenChange">
    <DialogPortal>
      <DialogContent
        data-testid="theme-settings-panel"
        class="fixed inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] top-auto z-50 flex w-auto flex-col overflow-hidden rounded-2xl border text-foreground transition-[background-color,border-color,box-shadow,backdrop-filter] duration-200 focus:outline-none sm:inset-x-auto sm:top-4 sm:right-4 sm:left-auto sm:w-[min(468px,calc(100vw-2rem))]"
        :class="[
          peeking ? 'h-auto sm:bottom-auto' : 'h-[min(84dvh,700px)] sm:bottom-4 sm:h-auto',
          panelSurfaceClass,
          !appStore.disablePageAnimation && 'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-4 data-[state=closed]:slide-out-to-bottom-4 sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=closed]:slide-out-to-bottom-0 sm:data-[state=open]:slide-in-from-right-4 sm:data-[state=closed]:slide-out-to-right-4 sm:data-[state=open]:zoom-in-[0.98] sm:data-[state=closed]:zoom-out-[0.98] motion-reduce:animate-none',
        ]"
        @interact-outside="handleInteractOutside"
        @escape-key-down="handleEscapeKeyDown"
        @keydown.meta.s.prevent="handleSave"
        @keydown.ctrl.s.prevent="handleSave"
      >
        <!-- Emerald signature top radial glow + subtle skewed SVG grid -->
        <div
          class="pointer-events-none absolute inset-x-0 top-0 h-28 overflow-hidden"
          aria-hidden="true"
        >
          <div
            class="absolute inset-0 bg-linear-to-r from-emerald-500 to-lime-300 mask-[radial-gradient(farthest-side_at_top,white,transparent)] opacity-22 dark:from-emerald-500/35 dark:to-lime-300/25 dark:opacity-75"
          >
            <svg
              class="absolute inset-x-0 inset-y-[-40%] h-[180%] w-full skew-y-[-14deg] fill-black/25 stroke-black/30 mix-blend-overlay dark:fill-white/5 dark:stroke-white/10"
            >
              <defs>
                <pattern :id="headerPatternId" width="48" height="40" patternUnits="userSpaceOnUse" x="-8" y="2">
                  <path d="M.5 40V.5H48" fill="none" />
                </pattern>
              </defs>
              <rect width="100%" height="100%" stroke-width="0" :fill="`url(#${headerPatternId})`" />
            </svg>
          </div>
          <div
            class="absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent via-emerald-500/45 to-transparent dark:via-emerald-400/40"
          />
        </div>

        <!-- Mobile floating sheet drag handle -->
        <div v-if="!peeking" class="relative z-1 flex shrink-0 justify-center pt-2 pb-1 sm:hidden" aria-hidden="true">
          <span class="h-1 w-10 rounded-full bg-foreground/20" />
        </div>

        <!-- Floating header -->
        <header
          class="relative z-1 flex shrink-0 items-center justify-between gap-2.5 px-4 transition-[padding] duration-200"
          :class="peeking ? 'py-2.5' : 'pt-3 pb-3 sm:pt-4'"
        >
          <div class="flex min-w-0 items-center gap-2.5">
            <span
              class="size-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/25 bg-emerald-500/12 text-emerald-600 shadow-xs dark:border-emerald-400/25 dark:bg-emerald-400/15 dark:text-emerald-400"
              :class="peeking ? 'hidden sm:inline-flex' : 'inline-flex'"
              aria-hidden="true"
            >
              <Icon icon="tabler:adjustments-horizontal" class="size-4" />
            </span>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <DialogTitle class="truncate text-sm font-semibold tracking-tight text-foreground">
                  主题设置
                </DialogTitle>
                <span
                  v-if="appStore.hasUnsavedSettings"
                  data-testid="settings-unsaved-badge"
                  class="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300"
                >
                  <span class="size-1.5 rounded-full bg-amber-500 dark:bg-amber-400" aria-hidden="true" />
                  <span :class="peeking && 'hidden sm:inline'">未保存 · </span>{{ dirtyCount }}
                </span>
              </div>
              <DialogDescription class="mt-0.5 truncate text-[11px] leading-snug text-foreground/65">
                {{ peeking ? '可自由滚动查看页面，点击右侧展开继续编辑' : activeSectionMeta.description }}
              </DialogDescription>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-1">
            <Button
              v-if="peeking && appStore.hasUnsavedSettings"
              type="button"
              size="xs"
              :disabled="appStore.savingThemeSettings"
              class="h-7 cursor-pointer rounded-full bg-emerald-600 px-2.5 text-[11px] leading-none font-medium text-white shadow-xs shadow-emerald-600/25 hover:bg-emerald-500 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400"
              @click="handleSave"
            >
              <span class="whitespace-nowrap"><Icon :icon="appStore.savingThemeSettings ? 'lucide:loader-circle' : 'tabler:device-floppy'" class="inline-icon mr-1" :class="appStore.savingThemeSettings && spinIconClass" aria-hidden="true" />保存</span>
            </Button>
            <button
              type="button"
              data-testid="settings-peek-toggle"
              :aria-pressed="peeking"
              :title="peeking ? '展开设置面板' : '折叠面板以透视完整页面'"
              class="inline-flex h-7 cursor-pointer items-center justify-center rounded-full border px-2.5 text-[11px] leading-none font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
              :class="peeking
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 shadow-xs dark:border-emerald-400/40 dark:bg-emerald-400/20 dark:text-emerald-300'
                : 'border-foreground/12 bg-background/55 text-foreground/75 hover:bg-background/85 hover:text-foreground dark:border-white/12 dark:bg-white/[0.06] dark:hover:bg-white/[0.12]'"
              @click="togglePeek"
            >
              <span class="whitespace-nowrap"><Icon :icon="peeking ? 'tabler:eye-off' : 'tabler:eye'" class="inline-icon mr-1" aria-hidden="true" />{{ peeking ? '展开' : '透视' }}</span>
            </button>
            <button
              type="button"
              data-testid="settings-close"
              :disabled="appStore.savingThemeSettings"
              class="inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-foreground/65 transition-colors hover:bg-foreground/[0.08] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 disabled:pointer-events-none disabled:opacity-50 dark:hover:bg-white/[0.1]"
              aria-label="关闭主题设置"
              @click="requestClose"
            >
              <Icon icon="lucide:x" class="size-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        <!-- Floating segmented pill tab bar -->
        <div
          v-show="!peeking"
          role="tablist"
          aria-label="主题设置分组"
          class="relative z-1 mx-4 mb-3 grid shrink-0 grid-cols-4 gap-1 rounded-xl border border-foreground/[0.08] bg-foreground/[0.045] p-1 dark:border-white/[0.08] dark:bg-white/[0.055]"
        >
          <button
            v-for="(section, index) in SETTINGS_SECTIONS"
            :id="`${panelIdPrefix}-tab-${section.id}`"
            :key="section.id"
            :ref="el => setTabButtonRef(el, index)"
            type="button"
            role="tab"
            :data-testid="`settings-tab-${section.id}`"
            :aria-selected="activeSection === section.id"
            :aria-controls="`${panelIdPrefix}-panel`"
            :tabindex="activeSection === section.id ? 0 : -1"
            :data-state="activeSection === section.id ? 'active' : 'inactive'"
            class="relative inline-flex min-w-0 cursor-pointer items-center justify-center gap-1 rounded-lg px-2 py-1 text-xs leading-4 font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
            :class="activeSection === section.id
              ? 'bg-background/95 text-emerald-600 shadow-xs ring-1 ring-emerald-500/20 dark:bg-background/85 dark:text-emerald-400 dark:ring-emerald-400/20'
              : 'text-foreground/65 hover:bg-background/45 hover:text-foreground dark:hover:bg-white/[0.06]'"
            @click="selectSection(section.id)"
            @keydown="handleTabKeydown($event, index)"
          >
            <span class="truncate"><Icon :icon="section.icon" class="inline-icon mr-1" aria-hidden="true" />{{ section.shortLabel }}</span>
            <template v-if="dirtySectionSet.has(section.id)">
              <span
                class="size-1.5 shrink-0 rounded-full bg-amber-500 dark:bg-amber-400"
                aria-hidden="true"
              />
              <span class="sr-only">（含未保存修改）</span>
            </template>
          </button>
        </div>

        <!-- Scrollable airy body -->
        <div
          v-show="!peeking"
          :id="`${panelIdPrefix}-panel`"
          ref="scrollBodyRef"
          role="tabpanel"
          :aria-labelledby="`${panelIdPrefix}-tab-${activeSection}`"
          class="relative z-1 min-h-0 flex-1 overflow-y-auto px-4 pb-3"
        >
          <ThemeSettingsSectionContent
            :section="activeSection"
            :model-value="formValues"
            :injected-body-background="appStore.injectedBodyBackground"
            :has-local-overrides="appStore.hasLocalOverrides"
            :ping-line-override-count="appStore.pingLineOverrideCount"
            :export-json-text="exportJsonText"
            :saving="appStore.savingThemeSettings"
            :copied-json="copiedJsonFeedback"
            :json-sync-version="jsonSyncVersion"
            :compact="true"
            @patch="handlePatch"
            @clear-local-overrides="handleClearLocalOverrides"
            @clear-ping-lines="handleClearPingLines"
            @import-json="handleImportJson"
            @copy-json="handleCopyJson"
            @reset-defaults="handleResetDefaults"
          />
        </div>

        <!-- Inline discard confirmation strip when closing with unsaved changes -->
        <div
          v-if="!peeking && confirmDiscardOpen && appStore.hasUnsavedSettings"
          data-testid="settings-discard-confirm"
          role="alert"
          class="relative z-1 mx-3 mt-1 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/12 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200"
        >
          <span class="min-w-0 font-medium">
            有 {{ dirtyCount }} 项修改未保存，放弃并关闭？
          </span>
          <div class="ml-auto flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              class="cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium text-amber-800/80 transition-colors hover:bg-amber-500/15 hover:text-amber-900 dark:text-amber-200/85 dark:hover:text-amber-100"
              @click="confirmDiscardOpen = false"
            >
              继续编辑
            </button>
            <button
              type="button"
              data-testid="settings-confirm-discard-close"
              class="cursor-pointer rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-[11px] font-medium text-red-700 transition-colors hover:bg-red-500/25 dark:border-red-400/40 dark:bg-red-500/20 dark:text-red-300"
              @click="confirmDiscardAndClose"
            >
              放弃并关闭
            </button>
          </div>
        </div>

        <!-- Floating frosted footer bar -->
        <footer
          v-show="!peeking"
          class="relative z-1 mx-3 mt-2 mb-3 flex shrink-0 items-center justify-between gap-2 rounded-xl border border-foreground/[0.08] bg-background/80 px-3 py-2.5 shadow-xs backdrop-blur-md dark:border-white/[0.09] dark:bg-background/72"
        >
          <div class="flex min-w-0 items-center gap-1.5 text-[11px]">
            <Icon
              v-if="appStore.savingThemeSettings"
              icon="lucide:loader-circle"
              class="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
              :class="spinIconClass"
              aria-hidden="true"
            />
            <span
              v-else
              class="size-1.5 shrink-0 rounded-full"
              :class="appStore.hasUnsavedSettings
                ? 'bg-amber-500 dark:bg-amber-400'
                : 'bg-emerald-500 dark:bg-emerald-400'"
              aria-hidden="true"
            />
            <span
              class="truncate tabular-nums"
              :class="appStore.hasUnsavedSettings ? 'font-medium text-foreground' : 'text-foreground/65'"
            >
              <template v-if="appStore.savingThemeSettings">
                正在保存到站点…
              </template>
              <template v-else-if="appStore.hasUnsavedSettings">
                {{ dirtyCount }} 项未保存 · 实时预览
              </template>
              <template v-else>
                已同步站点配置
              </template>
            </span>
          </div>

          <div class="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              data-testid="settings-discard"
              :disabled="!appStore.hasUnsavedSettings || appStore.savingThemeSettings"
              class="h-7 cursor-pointer rounded-full px-2.5 text-xs leading-none text-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground dark:hover:bg-white/[0.08]"
              @click="handleDiscard"
            >
              <span class="whitespace-nowrap"><Icon icon="tabler:rotate-2" class="inline-icon mr-1" aria-hidden="true" />还原</span>
            </Button>
            <Button
              type="button"
              size="xs"
              data-testid="settings-save"
              title="保存到站点 (Ctrl / ⌘ + S)"
              :disabled="!appStore.hasUnsavedSettings || appStore.savingThemeSettings"
              class="h-7 cursor-pointer rounded-full px-3.5 text-xs leading-none font-medium transition-all"
              :class="appStore.hasUnsavedSettings || appStore.savingThemeSettings
                ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25 hover:bg-emerald-500 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400'
                : 'border border-foreground/[0.08] bg-foreground/[0.06] text-foreground/45 shadow-none disabled:opacity-100 dark:border-white/[0.09] dark:bg-white/[0.07] dark:text-foreground/45'"
              @click="handleSave"
            >
              <span class="whitespace-nowrap"><Icon :icon="appStore.savingThemeSettings ? 'lucide:loader-circle' : 'tabler:device-floppy'" class="inline-icon mr-1" :class="appStore.savingThemeSettings && spinIconClass" aria-hidden="true" />{{ appStore.savingThemeSettings ? '保存中' : '保存' }}</span>
            </Button>
          </div>
        </footer>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
