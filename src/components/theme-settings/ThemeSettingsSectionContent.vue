<script setup lang="ts">
import type { SettingsSectionId, ThemeSettingFieldKey, ThemeSettingsFormValues } from './types'
import { Icon } from '@iconify/vue'
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import MarkdownRenderer from '@/components/MarkdownRenderer.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { DEFAULT_THEME_SETTINGS, isValidThemeHttpUrl, isValidThemeMediaUrl } from '@/utils/api'

const props = withDefaults(defineProps<{
  section: SettingsSectionId
  modelValue: ThemeSettingsFormValues
  injectedBodyBackground?: boolean
  hasLocalOverrides?: boolean
  pingLineOverrideCount?: number
  exportJsonText?: string
  saving?: boolean
  copiedJson?: boolean
  jsonSyncVersion?: number
  compact?: boolean
}>(), {
  injectedBodyBackground: false,
  hasLocalOverrides: false,
  pingLineOverrideCount: 0,
  exportJsonText: '',
  saving: false,
  copiedJson: false,
  jsonSyncVersion: 0,
  compact: false,
})

const emit = defineEmits<{
  'patch': [patch: Partial<ThemeSettingsFormValues>]
  'update:field': [key: ThemeSettingFieldKey, value: ThemeSettingsFormValues[ThemeSettingFieldKey]]
  'clearLocalOverrides': []
  'clearPingLines': []
  'importJson': [raw: string]
  'copyJson': []
  'resetDefaults': []
}>()

const idPrefix = useId()
function fieldId(name: string): string {
  return `${idPrefix}-${name}`
}

function setField<K extends ThemeSettingFieldKey>(key: K, value: ThemeSettingsFormValues[K]) {
  emit('update:field', key, value)
  emit('patch', { [key]: value } as Partial<ThemeSettingsFormValues>)
}

type StringSettingFieldKey = {
  [K in ThemeSettingFieldKey]: ThemeSettingsFormValues[K] extends string ? K : never
}[ThemeSettingFieldKey]

function setStringField(key: StringSettingFieldKey, value: string | number) {
  setField(key, String(value))
}

function isValidOptionalHttpUrl(value: string): boolean {
  return !value.trim() || isValidThemeHttpUrl(value)
}

function isValidOptionalMediaUrl(value: string): boolean {
  return !value.trim() || isValidThemeMediaUrl(value)
}

const themeModeOptions: ReadonlyArray<{
  value: ThemeSettingsFormValues['defaultThemeMode']
  label: string
  icon: string
}> = [
  { value: 'auto', label: '跟随系统', icon: 'tabler:device-desktop' },
  { value: 'light', label: '浅色', icon: 'tabler:sun' },
  { value: 'dark', label: '暗色', icon: 'tabler:moon' },
]

const viewModeOptions: ReadonlyArray<{
  value: ThemeSettingsFormValues['defaultViewMode']
  label: string
  icon: string
}> = [
  { value: 'card', label: '卡片视图', icon: 'tabler:layout-grid' },
  { value: 'list', label: '列表视图', icon: 'tabler:table' },
]

const earthViewOptions: ReadonlyArray<{
  value: ThemeSettingsFormValues['earthViewMode']
  title: string
  description: string
  icon: string
}> = [
  {
    value: 'earth',
    title: '旋转地球',
    description: '3D 地球自动旋转与统计卡',
    icon: 'tabler:globe',
  },
  {
    value: 'earth-stop',
    title: '静态地球',
    description: '固定视角地球，降低占用',
    icon: 'tabler:world',
  },
  {
    value: 'maps',
    title: '世界地图',
    description: 'ECharts 平面地理分布',
    icon: 'tabler:map-2',
  },
  {
    value: 'cards',
    title: '仅统计卡片',
    description: '紧凑呈现核心汇总数据',
    icon: 'tabler:cards',
  },
  {
    value: 'hide',
    title: '隐藏顶部',
    description: '直接聚焦下方节点列表',
    icon: 'tabler:eye-off',
  },
]

const backgroundTypeOptions: ReadonlyArray<{
  value: ThemeSettingsFormValues['backgroundType']
  label: string
  icon: string
}> = [
  { value: 'image', label: '图片壁纸', icon: 'tabler:photo' },
  { value: 'video', label: '循环视频', icon: 'tabler:video' },
]

const markdownHints = [
  '**粗体**',
  '*斜体*',
  '`代码`',
  '[链接](https://)',
  '![图片](https://)',
]

const defaultIcpUrl = DEFAULT_THEME_SETTINGS.icpUrl
const lightBgUrlInvalid = computed(() => !isValidOptionalMediaUrl(props.modelValue.lightBackgroundUrl))
const darkBgUrlInvalid = computed(() => !isValidOptionalMediaUrl(props.modelValue.darkBackgroundUrl))
const icpUrlInvalid = computed(() => !isValidOptionalHttpUrl(props.modelValue.icpUrl))
const icpUrlEmpty = computed(() => !props.modelValue.icpUrl.trim())
const policeUrlInvalid = computed(() => !isValidOptionalHttpUrl(props.modelValue.policeUrl))

const hasStoredAnnouncement = computed(() =>
  Boolean(props.modelValue.alertTitle.trim() || props.modelValue.alertContent.trim()),
)

const blurControlDisabled = computed(() => props.injectedBodyBackground || !props.modelValue.backgroundEnabled)
const overlayControlDisabled = computed(() => !props.injectedBodyBackground && !props.modelValue.backgroundEnabled)

const blurReadout = computed(() => {
  const val = props.modelValue.backgroundBlur
  if (props.injectedBodyBackground) {
    return val === 0
      ? '原生壁纸不生效'
      : `${val}px (原生壁纸不生效)`
  }
  return val === 0
    ? '关闭 (0px)'
    : `${val}px`
})

const overlayReadout = computed(() => {
  const val = props.modelValue.backgroundOverlay
  if (val === 0) {
    return props.injectedBodyBackground
      ? '0 (不额外叠加)'
      : '0 (关闭)'
  }
  if (val < 0) {
    return props.injectedBodyBackground
      ? `${val}% (原生壁纸不生效)`
      : `${val}% (背景透明 ${100 - Math.abs(val)}%)`
  }
  return `+${val}% (额外压暗 ${val}%)`
})

const cardClass = computed(() =>
  props.compact
    ? 'rounded-xl border border-foreground/[0.08] bg-background/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] dark:border-white/[0.08] dark:bg-white/[0.035] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] p-3'
    : 'rounded-xl border border-foreground/[0.08] bg-background/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] dark:border-white/[0.08] dark:bg-white/[0.035] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] p-3.5',
)

// Collapsible JSON import/export & two-step clear confirmation inside footer maintenance card
const jsonPanelOpen = ref(false)
const jsonDraftText = ref(props.exportJsonText)
const jsonEdited = ref(false)
const confirmingClearPingLines = ref(false)
let clearPingConfirmTimer: ReturnType<typeof setTimeout> | null = null

watch(
  () => props.exportJsonText,
  (next) => {
    if (!jsonEdited.value)
      jsonDraftText.value = next
  },
)

watch(
  () => props.jsonSyncVersion,
  () => {
    jsonDraftText.value = props.exportJsonText
    jsonEdited.value = false
  },
)

watch(
  () => props.section,
  () => {
    confirmingClearPingLines.value = false
    if (clearPingConfirmTimer) {
      clearTimeout(clearPingConfirmTimer)
      clearPingConfirmTimer = null
    }
  },
)

function toggleJsonPanel() {
  jsonPanelOpen.value = !jsonPanelOpen.value
  if (jsonPanelOpen.value && !jsonEdited.value)
    jsonDraftText.value = props.exportJsonText
}

function handleJsonInput(val: string | number) {
  jsonDraftText.value = String(val)
  jsonEdited.value = true
}

function syncJsonFromDraft() {
  jsonDraftText.value = props.exportJsonText
  jsonEdited.value = false
}

function handleImportJson() {
  if (props.saving)
    return
  const raw = jsonDraftText.value.trim()
  if (!raw)
    return
  emit('importJson', raw)
}

function handleCopyJson() {
  emit('copyJson')
}

function handleBlurSlider(values: number[] | undefined) {
  if (values && values[0] !== undefined)
    setField('backgroundBlur', values[0])
}

function handleOverlaySlider(values: number[] | undefined) {
  if (values && values[0] !== undefined)
    setField('backgroundOverlay', values[0])
}

function handleClearPingLinesClick() {
  if (props.pingLineOverrideCount === 0 || props.saving)
    return
  if (!confirmingClearPingLines.value) {
    confirmingClearPingLines.value = true
    if (clearPingConfirmTimer)
      clearTimeout(clearPingConfirmTimer)
    clearPingConfirmTimer = setTimeout(() => {
      confirmingClearPingLines.value = false
      clearPingConfirmTimer = null
    }, 4000)
    return
  }
  confirmingClearPingLines.value = false
  if (clearPingConfirmTimer) {
    clearTimeout(clearPingConfirmTimer)
    clearPingConfirmTimer = null
  }
  emit('clearPingLines')
}

watch(
  () => props.pingLineOverrideCount,
  (count) => {
    if (count === 0)
      confirmingClearPingLines.value = false
  },
)

onBeforeUnmount(() => {
  if (clearPingConfirmTimer)
    clearTimeout(clearPingConfirmTimer)
})
</script>

<template>
  <div :class="compact ? 'space-y-3' : 'space-y-3.5'">
    <!-- 1. 外观与显示 -->
    <template v-if="section === 'appearance'">
      <section :class="cardClass" class="space-y-3.5">
        <div class="space-y-2">
          <div>
            <h3 class="text-xs font-semibold tracking-tight text-foreground">
              默认主题模式
            </h3>
            <p class="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
              访客首次访问时的默认主题，手动切换后优先记住其选择
            </p>
          </div>
          <div
            class="grid grid-cols-3 gap-1 rounded-lg border border-foreground/[0.07] bg-foreground/[0.045] p-1 dark:border-white/[0.08] dark:bg-white/[0.05]"
            role="group"
            aria-label="默认主题模式"
          >
            <button
              v-for="option in themeModeOptions"
              :key="option.value"
              type="button"
              :data-testid="`settings-default-theme-${option.value}`"
              :aria-pressed="modelValue.defaultThemeMode === option.value"
              class="inline-flex min-w-0 cursor-pointer items-center justify-center rounded-md px-2 py-1 text-xs leading-4 font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
              :class="modelValue.defaultThemeMode === option.value
                ? 'bg-background text-emerald-700 shadow-xs ring-1 ring-emerald-500/35 dark:text-emerald-300 dark:ring-emerald-400/35'
                : 'text-muted-foreground hover:text-foreground'"
              @click="setField('defaultThemeMode', option.value)"
            >
              <span class="truncate"><Icon :icon="option.icon" class="inline-icon mr-1.5" aria-hidden="true" />{{ option.label }}</span>
            </button>
          </div>
        </div>

        <div class="border-t border-border/50 pt-3 space-y-2">
          <div>
            <h3 class="text-xs font-semibold tracking-tight text-foreground">
              默认节点视图
            </h3>
            <p class="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
              首页服务器列表的默认展示形态
            </p>
          </div>
          <div
            class="grid grid-cols-2 gap-1 rounded-lg border border-foreground/[0.07] bg-foreground/[0.045] p-1 dark:border-white/[0.08] dark:bg-white/[0.05]"
            role="group"
            aria-label="默认节点视图"
          >
            <button
              v-for="option in viewModeOptions"
              :key="option.value"
              type="button"
              :data-testid="`settings-default-view-${option.value}`"
              :aria-pressed="modelValue.defaultViewMode === option.value"
              class="inline-flex min-w-0 cursor-pointer items-center justify-center rounded-md px-2.5 py-1 text-xs leading-4 font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
              :class="modelValue.defaultViewMode === option.value
                ? 'bg-background text-emerald-700 shadow-xs ring-1 ring-emerald-500/35 dark:text-emerald-300 dark:ring-emerald-400/35'
                : 'text-muted-foreground hover:text-foreground'"
              @click="setField('defaultViewMode', option.value)"
            >
              <span class="truncate"><Icon :icon="option.icon" class="inline-icon mr-1.5" aria-hidden="true" />{{ option.label }}</span>
            </button>
          </div>
        </div>
      </section>

      <section :class="cardClass" class="space-y-2.5">
        <div>
          <h3 class="text-xs font-semibold tracking-tight text-foreground">
            首页顶部展示
          </h3>
          <p class="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
            选择顶部地理视图与全局统计卡片的呈现方式
          </p>
        </div>
        <div
          class="grid gap-2"
          :class="compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'"
          role="group"
          aria-label="首页顶部展示模式"
        >
          <button
            v-for="option in earthViewOptions"
            :key="option.value"
            type="button"
            :data-testid="`settings-earth-mode-${option.value}`"
            :aria-pressed="modelValue.earthViewMode === option.value"
            class="group relative flex min-w-0 cursor-pointer flex-col items-start gap-1.5 rounded-lg border p-2.5 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
            :class="modelValue.earthViewMode === option.value
              ? 'border-emerald-500/55 bg-emerald-500/8 text-emerald-700 shadow-xs dark:border-emerald-400/50 dark:bg-emerald-500/12 dark:text-emerald-300'
              : 'border-border/60 bg-background/65 text-foreground hover:border-border hover:bg-background dark:bg-background/35 dark:hover:bg-background/55'"
            @click="setField('earthViewMode', option.value)"
          >
            <div class="flex w-full items-center justify-between gap-2">
              <span
                class="inline-flex size-7 shrink-0 items-center justify-center rounded-md transition-colors"
                :class="modelValue.earthViewMode === option.value
                  ? 'bg-emerald-500/15 text-emerald-600 dark:bg-emerald-400/20 dark:text-emerald-300'
                  : 'bg-muted/80 text-muted-foreground group-hover:text-foreground'"
              >
                <Icon :icon="option.icon" class="size-4" aria-hidden="true" />
              </span>
              <span
                v-if="modelValue.earthViewMode === option.value"
                class="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white dark:bg-emerald-500"
              >
                <Icon icon="tabler:check" class="size-2.5" aria-hidden="true" />
              </span>
            </div>
            <div class="min-w-0 w-full">
              <div class="truncate text-xs font-medium">
                {{ option.title }}
              </div>
              <p class="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                {{ option.description }}
              </p>
            </div>
          </button>
        </div>
      </section>

      <section :class="cardClass" class="divide-y divide-border/50">
        <div class="flex items-center justify-between gap-3 pb-3">
          <label :for="fieldId('offlineNodesLast')" class="min-w-0 flex-1 cursor-pointer">
            <span class="block text-xs font-medium text-foreground">离线节点后置</span>
            <span class="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
              默认顺序下将离线服务器自动排至列表末尾
            </span>
          </label>
          <Switch
            :id="fieldId('offlineNodesLast')"
            data-testid="settings-offline-nodes-last"
            :model-value="modelValue.offlineNodesLast"
            @update:model-value="val => setField('offlineNodesLast', val)"
          />
        </div>

        <div class="flex items-center justify-between gap-3 py-3">
          <label :for="fieldId('visitorInfoCardEnabled')" class="min-w-0 flex-1 cursor-pointer">
            <span class="block text-xs font-medium text-foreground">访客信息浮标</span>
            <span class="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
              页面底部展示访客 IP、归属地及地球飞线连接
            </span>
          </label>
          <Switch
            :id="fieldId('visitorInfoCardEnabled')"
            data-testid="settings-visitor-info-card"
            :model-value="modelValue.visitorInfoCardEnabled"
            @update:model-value="val => setField('visitorInfoCardEnabled', val)"
          />
        </div>

        <div class="flex items-center justify-between gap-3 py-3">
          <label :for="fieldId('disablePageAnimation')" class="min-w-0 flex-1 cursor-pointer">
            <span class="block text-xs font-medium text-foreground">
              <Icon
                icon="tabler:sparkles"
                class="inline-icon mr-1 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />减少页面动效
            </span>
            <span class="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
              关闭入场过渡、地球自动旋转与图表平滑动画
            </span>
          </label>
          <Switch
            :id="fieldId('disablePageAnimation')"
            data-testid="settings-disable-page-animation"
            :model-value="modelValue.disablePageAnimation"
            @update:model-value="val => setField('disablePageAnimation', val)"
          />
        </div>

        <div class="flex items-center justify-between gap-3 pt-3">
          <label :for="fieldId('hideAdminEntryWhenLoggedOut')" class="min-w-0 flex-1 cursor-pointer">
            <span class="block text-xs font-medium text-foreground">未登录隐藏后台入口</span>
            <span class="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
              对未登录访客隐藏顶栏右侧的管理后台跳转图标
            </span>
          </label>
          <Switch
            :id="fieldId('hideAdminEntryWhenLoggedOut')"
            data-testid="settings-hide-admin-entry"
            :model-value="modelValue.hideAdminEntryWhenLoggedOut"
            @update:model-value="val => setField('hideAdminEntryWhenLoggedOut', val)"
          />
        </div>
      </section>
    </template>

    <!-- 2. 首页公告 -->
    <template v-else-if="section === 'announcement'">
      <section :class="cardClass" class="space-y-3.5">
        <div class="flex items-center justify-between gap-3">
          <label :for="fieldId('alertEnabled')" class="min-w-0 flex-1 cursor-pointer">
            <span class="block text-xs font-semibold tracking-tight text-foreground">启用首页公告</span>
            <span class="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
              在首页顶部展示醒目横幅公告，支持轻量 Markdown 语法
            </span>
          </label>
          <Switch
            :id="fieldId('alertEnabled')"
            data-testid="settings-alert-enabled"
            :model-value="modelValue.alertEnabled"
            @update:model-value="val => setField('alertEnabled', val)"
          />
        </div>

        <template v-if="modelValue.alertEnabled">
          <div class="space-y-1.5 border-t border-border/50 pt-3">
            <label :for="fieldId('alertTitle')" class="block text-xs font-medium text-foreground">
              公告标题
              <span class="ml-1 font-normal text-muted-foreground">（可选）</span>
            </label>
            <Input
              :id="fieldId('alertTitle')"
              data-testid="settings-alert-title"
              :model-value="modelValue.alertTitle"
              placeholder="例如：节点维护通知 / 线路升级公告"
              class="h-8.5 bg-background/80 text-xs md:text-xs dark:bg-background/45"
              @update:model-value="(val: string | number) => setStringField('alertTitle', val)"
            />
          </div>

          <div class="space-y-1.5">
            <label :for="fieldId('alertContent')" class="block text-xs font-medium text-foreground">
              公告正文
              <span class="ml-1 font-normal text-muted-foreground">（支持 Markdown）</span>
            </label>
            <Textarea
              :id="fieldId('alertContent')"
              data-testid="settings-alert-content"
              :model-value="modelValue.alertContent"
              rows="5"
              placeholder="输入公告内容，支持 **加粗**、*斜体*、`行内代码`、[链接](https://...) 与换行"
              class="min-h-28 bg-background/80 text-xs leading-relaxed md:text-xs dark:bg-background/45"
              @update:model-value="(val: string | number) => setStringField('alertContent', val)"
            />
            <div class="flex flex-wrap items-center gap-1 pt-0.5">
              <span class="text-[10px] text-muted-foreground">支持语法：</span>
              <code
                v-for="hint in markdownHints"
                :key="hint"
                class="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
              >{{ hint }}</code>
            </div>
          </div>
        </template>

        <div
          v-else
          class="rounded-lg border border-dashed border-border/70 bg-background/45 px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground"
        >
          <template v-if="hasStoredAnnouncement">
            首页公告当前处于关闭状态，已编辑的标题与内容仍会保留，重新开启后立即恢复展示。
          </template>
          <template v-else>
            开启上方开关后可编辑公告标题、正文，并即时预览首页公告横幅效果。
          </template>
        </div>
      </section>

      <section
        v-if="modelValue.alertEnabled"
        :class="cardClass"
        data-testid="settings-alert-preview"
        class="space-y-2.5"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold tracking-tight text-foreground">
            <Icon icon="tabler:speakerphone" class="inline-icon mr-1.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />实时预览
          </span>
          <span class="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:border-emerald-400/25 dark:text-emerald-300">
            首页横幅样式
          </span>
        </div>

        <div class="rounded-lg border border-border/60 bg-background/85 px-3.5 py-3 shadow-xs dark:bg-background/60">
          <template v-if="hasStoredAnnouncement">
            <div
              v-if="modelValue.alertTitle.trim()"
              class="mb-1 text-sm font-medium tracking-tight text-foreground break-words"
            >
              {{ modelValue.alertTitle }}
            </div>
            <div
              v-if="modelValue.alertContent.trim()"
              class="text-xs text-muted-foreground break-words"
            >
              <MarkdownRenderer :content="modelValue.alertContent" />
            </div>
            <p v-else class="text-xs italic text-muted-foreground">
              公告正文为空时首页不会渲染横幅，请填写正文内容
            </p>
          </template>
          <p v-else class="text-xs text-muted-foreground">
            在上方输入标题或 Markdown 正文，此处将实时渲染预览效果
          </p>
        </div>
      </section>
    </template>

    <!-- 3. 背景壁纸 -->
    <template v-else-if="section === 'background'">
      <div
        v-if="injectedBodyBackground"
        data-testid="settings-native-wallpaper-notice"
        class="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3"
        role="status"
      >
        <Icon
          icon="lucide:info"
          class="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
          aria-hidden="true"
        />
        <div class="min-w-0 flex-1 space-y-0.5">
          <p class="text-xs font-medium text-amber-800 dark:text-amber-300">
            检测到 CFSM 原生壁纸已生效
          </p>
          <p class="text-[11px] leading-relaxed text-amber-800/85 dark:text-amber-200/85">
            原生壁纸优先级高于下方自定义背景链接与模糊度；暗色模式默认自带 50% 深色底幕，浅色模式无底幕。
          </p>
        </div>
      </div>

      <section :class="cardClass" class="space-y-3.5">
        <div class="flex items-center justify-between gap-3">
          <label :for="fieldId('backgroundEnabled')" class="min-w-0 flex-1 cursor-pointer">
            <span class="block text-xs font-semibold tracking-tight text-foreground">启用主题自定义背景</span>
            <span class="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
              未启用 CFSM 原生壁纸时，展示自定义图片或循环视频
            </span>
          </label>
          <Switch
            :id="fieldId('backgroundEnabled')"
            data-testid="settings-background-enabled"
            :model-value="modelValue.backgroundEnabled"
            @update:model-value="val => setField('backgroundEnabled', val)"
          />
        </div>

        <div
          v-if="modelValue.backgroundEnabled"
          class="space-y-3 border-t border-border/50 pt-3 transition-opacity"
          :class="injectedBodyBackground && 'opacity-75'"
        >
          <div class="space-y-1.5">
            <span class="block text-xs font-medium text-foreground">背景类型</span>
            <div
              class="grid grid-cols-2 gap-1 rounded-lg border border-foreground/[0.07] bg-foreground/[0.045] p-1 dark:border-white/[0.08] dark:bg-white/[0.05]"
              role="group"
              aria-label="自定义背景类型"
            >
              <button
                v-for="option in backgroundTypeOptions"
                :key="option.value"
                type="button"
                :data-testid="`settings-background-type-${option.value}`"
                :aria-pressed="modelValue.backgroundType === option.value"
                class="inline-flex min-w-0 cursor-pointer items-center justify-center rounded-md px-2.5 py-1 text-xs leading-4 font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                :class="modelValue.backgroundType === option.value
                  ? 'bg-background text-emerald-700 shadow-xs ring-1 ring-emerald-500/35 dark:text-emerald-300 dark:ring-emerald-400/35'
                  : 'text-muted-foreground hover:text-foreground'"
                @click="setField('backgroundType', option.value)"
              >
                <span class="truncate"><Icon :icon="option.icon" class="inline-icon mr-1.5" aria-hidden="true" />{{ option.label }}</span>
              </button>
            </div>
          </div>

          <div class="space-y-1.5">
            <label :for="fieldId('lightBackgroundUrl')" class="block text-xs font-medium text-foreground">
              浅色模式背景链接
            </label>
            <Input
              :id="fieldId('lightBackgroundUrl')"
              data-testid="settings-light-background-url"
              type="url"
              :model-value="modelValue.lightBackgroundUrl"
              :aria-invalid="lightBgUrlInvalid || undefined"
              :placeholder="modelValue.backgroundType === 'video' ? 'https://example.com/light.mp4' : 'https://example.com/light.webp 或 /bg.webp'"
              class="h-8.5 bg-background/80 text-xs md:text-xs dark:bg-background/45"
              @update:model-value="(val: string | number) => setStringField('lightBackgroundUrl', val)"
            />
            <p
              v-if="lightBgUrlInvalid"
              class="flex items-start gap-1 text-[11px] leading-relaxed text-amber-700 dark:text-amber-400"
            >
              <Icon icon="lucide:triangle-alert" class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>仅支持 http(s):// 或站内相对路径（保存时无效链接将被清空）</span>
            </p>
          </div>

          <div class="space-y-1.5">
            <label :for="fieldId('darkBackgroundUrl')" class="block text-xs font-medium text-foreground">
              暗色模式背景链接
              <span class="ml-1 font-normal text-muted-foreground">（可选）</span>
            </label>
            <Input
              :id="fieldId('darkBackgroundUrl')"
              data-testid="settings-dark-background-url"
              type="url"
              :model-value="modelValue.darkBackgroundUrl"
              :aria-invalid="darkBgUrlInvalid || undefined"
              placeholder="留空时自动复用浅色背景链接"
              class="h-8.5 bg-background/80 text-xs md:text-xs dark:bg-background/45"
              @update:model-value="(val: string | number) => setStringField('darkBackgroundUrl', val)"
            />
            <p
              v-if="darkBgUrlInvalid"
              class="flex items-start gap-1 text-[11px] leading-relaxed text-amber-700 dark:text-amber-400"
            >
              <Icon icon="lucide:triangle-alert" class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>仅支持 http(s):// 或站内相对路径（保存时无效链接将被清空）</span>
            </p>
          </div>

          <p class="text-[11px] leading-relaxed text-muted-foreground">
            仅填写一项时浅色与暗色模式自动互相回退；推荐使用轻量 WebP 图片或压缩 MP4 视频。
          </p>
        </div>
      </section>

      <section :class="cardClass" class="space-y-4">
        <div class="space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-semibold tracking-tight text-foreground">背景模糊度</span>
            <div class="flex items-center gap-1.5">
              <button
                v-if="!blurControlDisabled && modelValue.backgroundBlur !== 0"
                type="button"
                class="cursor-pointer text-[11px] text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
                @click="setField('backgroundBlur', 0)"
              >
                归零
              </button>
              <span class="inline-flex items-center rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium tabular-nums text-emerald-700 dark:border-emerald-400/25 dark:text-emerald-300">
                {{ blurReadout }}
              </span>
            </div>
          </div>

          <div class="px-0.5">
            <Slider
              data-testid="settings-background-blur"
              aria-label="背景模糊度"
              :aria-valuetext="blurReadout"
              :disabled="blurControlDisabled"
              :model-value="[modelValue.backgroundBlur]"
              :min="0"
              :max="100"
              :step="1"
              @update:model-value="handleBlurSlider"
            />
          </div>

          <div class="flex items-center justify-between text-[10px] tabular-nums text-muted-foreground">
            <span>0px 清晰</span>
            <span>50px</span>
            <span>100px 强模糊</span>
          </div>
        </div>

        <div class="space-y-2.5 border-t border-border/50 pt-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-semibold tracking-tight text-foreground">{{ injectedBodyBackground ? '背景额外遮罩' : '背景遮罩强度' }}</span>
            <div class="flex items-center gap-1.5">
              <button
                v-if="!overlayControlDisabled && modelValue.backgroundOverlay !== 0"
                type="button"
                class="cursor-pointer text-[11px] text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
                @click="setField('backgroundOverlay', 0)"
              >
                归零
              </button>
              <span class="inline-flex items-center rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium tabular-nums text-emerald-700 dark:border-emerald-400/25 dark:text-emerald-300">
                {{ overlayReadout }}
              </span>
            </div>
          </div>

          <div class="px-0.5">
            <Slider
              data-testid="settings-background-overlay"
              aria-label="背景遮罩强度"
              :aria-valuetext="overlayReadout"
              :disabled="overlayControlDisabled"
              :model-value="[injectedBodyBackground ? Math.max(0, modelValue.backgroundOverlay) : modelValue.backgroundOverlay]"
              :min="injectedBodyBackground ? 0 : -100"
              :max="100"
              :step="1"
              @update:model-value="handleOverlaySlider"
            />
          </div>

          <div class="flex items-center justify-between text-[10px] tabular-nums text-muted-foreground">
            <span>{{ injectedBodyBackground ? '0% 不额外叠加' : '-100% 透明' }}</span>
            <span v-if="injectedBodyBackground">+50%</span>
            <button
              v-else
              type="button"
              :disabled="overlayControlDisabled"
              class="cursor-pointer rounded px-1.5 py-0.5 transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
              :class="modelValue.backgroundOverlay === 0 && 'font-medium text-emerald-600 dark:text-emerald-400'"
              @click="setField('backgroundOverlay', 0)"
            >
              0 (重置)
            </button>
            <span>+100% 额外压暗</span>
          </div>
          <p class="text-[11px] leading-relaxed text-muted-foreground">
            <template v-if="injectedBodyBackground">
              0 表示不额外叠加；正值在现有背景上继续压暗，负值仅用于降低主题自定义背景的不透明度。
            </template>
            <template v-else>
              负值降低自定义背景不透明度，0 表示关闭，正值在背景上方叠加黑色半透明遮罩。
            </template>
          </p>
        </div>
      </section>
    </template>

    <!-- 4. 页脚与维护 -->
    <template v-else-if="section === 'footer'">
      <section :class="cardClass" class="space-y-3">
        <div class="flex items-center justify-between gap-3">
          <label :for="fieldId('icpEnabled')" class="min-w-0 flex-1 cursor-pointer">
            <span class="block text-xs font-semibold tracking-tight text-foreground">显示 ICP 备案</span>
            <span class="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
              在页脚底部居中展示网站 ICP 备案号及查询链接
            </span>
          </label>
          <Switch
            :id="fieldId('icpEnabled')"
            data-testid="settings-icp-enabled"
            :model-value="modelValue.icpEnabled"
            @update:model-value="val => setField('icpEnabled', val)"
          />
        </div>

        <div v-if="modelValue.icpEnabled" class="space-y-2.5 border-t border-border/50 pt-3">
          <div class="space-y-1.5">
            <label :for="fieldId('icpNumber')" class="block text-xs font-medium text-foreground">
              ICP 备案号
            </label>
            <Input
              :id="fieldId('icpNumber')"
              data-testid="settings-icp-number"
              :model-value="modelValue.icpNumber"
              placeholder="例如：京ICP备2026000001号-1"
              class="h-8.5 bg-background/80 text-xs md:text-xs dark:bg-background/45"
              @update:model-value="(val: string | number) => setStringField('icpNumber', val)"
            />
          </div>

          <div class="space-y-1.5">
            <label :for="fieldId('icpUrl')" class="block text-xs font-medium text-foreground">
              查询链接
            </label>
            <Input
              :id="fieldId('icpUrl')"
              data-testid="settings-icp-url"
              type="url"
              :model-value="modelValue.icpUrl"
              :aria-invalid="icpUrlInvalid || undefined"
              placeholder="https://beian.miit.gov.cn/"
              class="h-8.5 bg-background/80 text-xs md:text-xs dark:bg-background/45"
              @update:model-value="(val: string | number) => setStringField('icpUrl', val)"
            />
            <p
              v-if="icpUrlInvalid"
              class="flex items-start gap-1 text-[11px] leading-relaxed text-amber-700 dark:text-amber-400"
            >
              <Icon icon="lucide:triangle-alert" class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>链接需以 http:// 或 https:// 开头，否则保存时回退默认工信部地址</span>
            </p>
            <p
              v-else-if="icpUrlEmpty"
              class="text-[11px] leading-relaxed text-muted-foreground"
            >
              留空将使用默认工信部地址（{{ defaultIcpUrl }}）
            </p>
          </div>
        </div>
      </section>

      <section :class="cardClass" class="space-y-3">
        <div class="flex items-center justify-between gap-3">
          <label :for="fieldId('policeEnabled')" class="min-w-0 flex-1 cursor-pointer">
            <span class="block text-xs font-semibold tracking-tight text-foreground">显示公安备案</span>
            <span class="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
              在页脚展示网安备案号及可选跳转地址
            </span>
          </label>
          <Switch
            :id="fieldId('policeEnabled')"
            data-testid="settings-police-enabled"
            :model-value="modelValue.policeEnabled"
            @update:model-value="val => setField('policeEnabled', val)"
          />
        </div>

        <div v-if="modelValue.policeEnabled" class="space-y-2.5 border-t border-border/50 pt-3">
          <div class="space-y-1.5">
            <label :for="fieldId('policeNumber')" class="block text-xs font-medium text-foreground">
              公安备案号
            </label>
            <Input
              :id="fieldId('policeNumber')"
              data-testid="settings-police-number"
              :model-value="modelValue.policeNumber"
              placeholder="例如：京公网安备 11010502000001号"
              class="h-8.5 bg-background/80 text-xs md:text-xs dark:bg-background/45"
              @update:model-value="(val: string | number) => setStringField('policeNumber', val)"
            />
          </div>

          <div class="space-y-1.5">
            <label :for="fieldId('policeUrl')" class="block text-xs font-medium text-foreground">
              查询链接
              <span class="ml-1 font-normal text-muted-foreground">（可选）</span>
            </label>
            <Input
              :id="fieldId('policeUrl')"
              data-testid="settings-police-url"
              type="url"
              :model-value="modelValue.policeUrl"
              :aria-invalid="policeUrlInvalid || undefined"
              placeholder="https://beian.mps.gov.cn/query/webSearch?code=..."
              class="h-8.5 bg-background/80 text-xs md:text-xs dark:bg-background/45"
              @update:model-value="(val: string | number) => setStringField('policeUrl', val)"
            />
            <p
              v-if="policeUrlInvalid"
              class="flex items-start gap-1 text-[11px] leading-relaxed text-amber-700 dark:text-amber-400"
            >
              <Icon icon="lucide:triangle-alert" class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>链接需以 http:// 或 https:// 开头，否则保存时将被清空</span>
            </p>
          </div>
        </div>
      </section>

      <!-- 配置管理与维护 -->
      <section :class="cardClass" class="space-y-3">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-xs font-semibold tracking-tight text-foreground">
              <Icon icon="tabler:code" class="inline-icon mr-1.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />配置管理与维护
            </h3>
            <div class="flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="xs"
                data-testid="settings-copy-json"
                class="cursor-pointer leading-none"
                @click="handleCopyJson"
              >
                <span class="whitespace-nowrap"><Icon :icon="copiedJson ? 'tabler:check' : 'tabler:copy'" class="inline-icon mr-1" aria-hidden="true" />{{ copiedJson ? '已复制' : '复制 JSON' }}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                data-testid="settings-maintenance-toggle"
                :aria-expanded="jsonPanelOpen"
                class="cursor-pointer leading-none"
                @click="toggleJsonPanel"
              >
                <span class="whitespace-nowrap">{{ jsonPanelOpen ? '收起 JSON' : '编辑 / 导入' }}<Icon :icon="jsonPanelOpen ? 'tabler:chevron-up' : 'tabler:chevron-down'" class="inline-icon ml-1" aria-hidden="true" /></span>
              </Button>
            </div>
          </div>
          <p class="text-[11px] leading-relaxed text-muted-foreground">
            导入导出主题 JSON，清理本机偏好或节点线路
          </p>
        </div>

        <div v-if="jsonPanelOpen" class="space-y-2 rounded-lg border border-border/60 bg-background/60 p-2.5 dark:bg-background/35">
          <Textarea
            data-testid="settings-json-textarea"
            aria-label="主题配置 JSON"
            :model-value="jsonDraftText"
            rows="6"
            spellcheck="false"
            placeholder="粘贴主题配置 JSON（支持标准扁平对象或旧版 configuration 数组格式）"
            class="min-h-32 bg-background/85 font-mono text-[11px] leading-relaxed md:text-[11px] dark:bg-background/50"
            @update:model-value="handleJsonInput"
          />
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="min-w-0 flex-1 text-[11px] text-muted-foreground">
              导入后仅更新草稿预览，确认效果后再点击保存生效
            </p>
            <div class="flex shrink-0 items-center gap-1.5">
              <Button
                v-if="jsonEdited"
                type="button"
                variant="ghost"
                size="xs"
                :disabled="saving"
                class="cursor-pointer"
                @click="syncJsonFromDraft"
              >
                还原当前
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                data-testid="settings-import-json"
                :disabled="saving || !jsonDraftText.trim()"
                class="cursor-pointer border-emerald-500/40 leading-none text-emerald-700 hover:bg-emerald-500/10 hover:text-emerald-700 dark:border-emerald-400/40 dark:text-emerald-300 dark:hover:text-emerald-300"
                @click="handleImportJson"
              >
                <span class="whitespace-nowrap"><Icon icon="tabler:upload" class="inline-icon mr-1" aria-hidden="true" />导入到草稿</span>
              </Button>
            </div>
          </div>
        </div>

        <div class="divide-y divide-border/50 border-t border-border/50">
          <div class="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-medium text-foreground">
                清除本机访客记忆
              </div>
              <p class="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                {{ hasLocalOverrides
                  ? '已记住本机切换的主题或视图，可能覆盖默认效果'
                  : '当前浏览器未覆盖站点默认主题或视图模式' }}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              data-testid="settings-clear-local-overrides"
              :disabled="!hasLocalOverrides"
              class="shrink-0 cursor-pointer leading-none"
              @click="emit('clearLocalOverrides')"
            >
              <span class="whitespace-nowrap"><Icon icon="tabler:trash" class="inline-icon mr-1" aria-hidden="true" />清除本机覆盖</span>
            </Button>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-medium text-foreground">
                清空节点自选线路
              </div>
              <p class="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                {{ pingLineOverrideCount > 0
                  ? `已有 ${pingLineOverrideCount} 台服务器保存了自定义 Ping 线路，清空后立即生效并恢复默认顺序`
                  : '当前没有节点级别的自定义 Ping 线路记录' }}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              data-testid="settings-clear-ping-lines"
              :disabled="saving || pingLineOverrideCount === 0"
              class="shrink-0 cursor-pointer leading-none"
              :class="confirmingClearPingLines && 'border-red-500/45 bg-red-500/12 text-red-600 hover:bg-red-500/20 hover:text-red-700 dark:border-red-400/45 dark:bg-red-500/15 dark:text-red-300 dark:hover:text-red-200'"
              @click="handleClearPingLinesClick"
            >
              <span class="whitespace-nowrap tabular-nums"><Icon icon="tabler:trash" class="inline-icon mr-1" aria-hidden="true" />{{ confirmingClearPingLines ? '再次点击确认' : `清空 (${pingLineOverrideCount})` }}</span>
            </Button>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-2.5">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-medium text-foreground">
                恢复全部默认设置
              </div>
              <p class="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                将 22 项配置重置为默认值，保存前可随时放弃
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              data-testid="settings-reset-defaults"
              :disabled="saving"
              class="shrink-0 cursor-pointer leading-none hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-600 dark:hover:border-red-400/40 dark:hover:text-red-400"
              @click="emit('resetDefaults')"
            >
              <span class="whitespace-nowrap"><Icon icon="tabler:rotate-2" class="inline-icon mr-1" aria-hidden="true" />重置草稿</span>
            </Button>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
