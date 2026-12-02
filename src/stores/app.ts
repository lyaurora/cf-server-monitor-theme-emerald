import type {
  BackgroundType,
  EarthViewMode,
  EditableThemeSettingKey,
  EditableThemeSettings,
  NodeViewMode,
  PublicSettings,
  ThemeMode,
  ThemeSettings,
} from '@/utils/api'
import type { ByteDecimalsConfig } from '@/utils/helper'
import { useDebounceFn, useEventListener, usePreferredDark, useStorage } from '@vueuse/core'
import { defineStore } from 'pinia'
import { computed, nextTick, ref, watch } from 'vue'
import { useNodesStore } from '@/stores/nodes'
import {
  clearNodePingLines,
  DEFAULT_THEME_SETTINGS,
  extractEditableThemeSettings,
  isValidThemeHttpUrl,
  isValidThemeMediaUrl,
  parseThemeSettingsImport,
  resolvePingLines,
  saveNodePingLines,
  saveThemeSettings,
  switchPingLine,
  THEME_SETTING_KEYS,
} from '@/utils/api'

export type { EditableThemeSettingKey, EditableThemeSettings, ThemeMode }
type Lang = 'zh-CN' | 'en-US'

/** 固定的字节精度配置 */
const BYTE_DECIMALS: ByteDecimalsConfig = {
  B: 0,
  KB: 0,
  MB: 1,
  GB: 1,
  TB: 2,
}

function isValidThemeMode(value: unknown): value is ThemeMode {
  return value === 'auto' || value === 'light' || value === 'dark'
}

export function isThemeSettingValueEqual<K extends EditableThemeSettingKey>(
  key: K,
  a: EditableThemeSettings[K],
  b: EditableThemeSettings[K],
): boolean {
  if (key === 'icpUrl') {
    const normA = String(a ?? '').trim() || DEFAULT_THEME_SETTINGS.icpUrl
    const normB = String(b ?? '').trim() || DEFAULT_THEME_SETTINGS.icpUrl
    return normA === normB
  }
  return a === b
}

export function getDirtyThemeSettingKeys(
  draft: EditableThemeSettings | null | undefined,
  saved: ThemeSettings | EditableThemeSettings | null | undefined,
): EditableThemeSettingKey[] {
  if (!draft)
    return []
  const baseline = saved ?? DEFAULT_THEME_SETTINGS
  return THEME_SETTING_KEYS.filter(key => !isThemeSettingValueEqual(key, draft[key], baseline[key]))
}

const useAppStore = defineStore('app', () => {
  const loading = ref<boolean>(true)

  // 使用同步 useStorage 避免首屏闪烁及异步竞态；null 表示用户未手动选择，回退到服务端默认配置
  const storedThemeMode = useStorage<ThemeMode | null>('themeMode', null)
  const lang = ref<Lang>('zh-CN')
  const publicSettings = ref<PublicSettings>()
  const nodeSelectedGroup = useStorage<string>('nodeSelectedGroup', 'all')
  const isLoggedIn = ref<boolean>(false)
  const savingPingLines = ref(new Set<string>())
  const settingsOpen = ref<boolean>(false)
  const settingsDraft = ref<EditableThemeSettings | null>(null)
  const savingThemeSettings = ref<boolean>(false)
  let pendingThemeSave = Promise.resolve()

  function enqueueThemeSave<T>(task: () => Promise<T>): Promise<T> {
    const run = pendingThemeSave.then(task)
    pendingThemeSave = run.then(() => undefined, () => undefined)
    return run
  }

  // 首页滚动位置记忆
  const homeScrollPosition = ref<number>(0)

  // 使用 null 表示未设置，始终随主题默认视图变化，直到用户手动切换
  const storedViewMode = useStorage<NodeViewMode | null>('nodeViewMode', null)

  const serverThemeSettings = computed<ThemeSettings>(() => {
    return publicSettings.value?.themeSettings ?? DEFAULT_THEME_SETTINGS
  })

  // 管理员编辑草稿时实时覆盖所有主题展示配置，但始终保留服务端最新的单节点探针线路选择
  const effectiveThemeSettings = computed<ThemeSettings>(() => {
    const base = serverThemeSettings.value
    if (!settingsDraft.value)
      return base
    return {
      ...base,
      ...settingsDraft.value,
      pingLinesByNode: base.pingLinesByNode,
    }
  })

  const dirtySettingKeys = computed<EditableThemeSettingKey[]>(() => {
    return getDirtyThemeSettingKeys(settingsDraft.value, serverThemeSettings.value)
  })
  const hasUnsavedSettings = computed<boolean>(() => dirtySettingKeys.value.length > 0)
  const hasLocalThemeOverride = computed<boolean>(() => storedThemeMode.value !== null)
  const hasLocalViewOverride = computed<boolean>(() => storedViewMode.value !== null)
  const hasLocalOverrides = computed<boolean>(() => hasLocalThemeOverride.value || hasLocalViewOverride.value)
  const pingLineOverrideCount = computed<number>(() => Object.keys(serverThemeSettings.value.pingLinesByNode).length)

  // 计算属性：从主题配置获取默认视图模式
  const defaultViewMode = computed<NodeViewMode>(() => {
    return effectiveThemeSettings.value.defaultViewMode
  })

  // 计算属性：从主题配置获取默认主题模式
  const defaultThemeMode = computed<ThemeMode>(() => {
    return effectiveThemeSettings.value.defaultThemeMode
  })

  // 校验视图模式是否为合法值
  function isValidViewMode(value: string | null): value is NodeViewMode {
    return value === 'card' || value === 'list'
  }

  // 当前实际使用的视图模式
  const nodeViewMode = computed<NodeViewMode>({
    get: () => {
      // 校验 storedViewMode 是否为合法值，非法值时使用默认值
      if (storedViewMode.value !== null && isValidViewMode(storedViewMode.value)) {
        return storedViewMode.value
      }
      return defaultViewMode.value
    },
    set: (val) => {
      storedViewMode.value = val
    },
  })

  // 字节格式化精度（固定配置）
  const byteDecimals: ByteDecimalsConfig = { ...BYTE_DECIMALS }

  // 计算属性：公告配置
  const alertEnabled = computed<boolean>(() => {
    return effectiveThemeSettings.value.alertEnabled
  })

  const alertTitle = computed<string>(() => {
    return effectiveThemeSettings.value.alertTitle
  })

  const alertContent = computed<string>(() => {
    return effectiveThemeSettings.value.alertContent
  })

  const visitorCountryCode = ref<string | null>(null)

  const earthViewMode = computed<EarthViewMode>(() => {
    return effectiveThemeSettings.value.earthViewMode
  })

  const visitorInfoCardEnabled = computed<boolean>(() => {
    return effectiveThemeSettings.value.visitorInfoCardEnabled
  })

  const hideAdminEntryWhenLoggedOut = computed<boolean>(() => {
    return effectiveThemeSettings.value.hideAdminEntryWhenLoggedOut
  })

  const disablePageAnimation = computed<boolean>(() => {
    return effectiveThemeSettings.value.disablePageAnimation
  })

  // 计算属性：离线节点后置（默认顺序下离线节点排到所有节点最后）
  const offlineNodesLast = computed<boolean>(() => {
    return effectiveThemeSettings.value.offlineNodesLast
  })

  // 计算属性：ICP 备案配置
  const icpEnabled = computed<boolean>(() => {
    return effectiveThemeSettings.value.icpEnabled
  })

  const icpNumber = computed<string>(() => {
    return effectiveThemeSettings.value.icpNumber
  })

  const icpUrl = computed<string>(() => {
    return isValidThemeHttpUrl(effectiveThemeSettings.value.icpUrl)
      ? effectiveThemeSettings.value.icpUrl.trim()
      : DEFAULT_THEME_SETTINGS.icpUrl
  })

  // 计算属性：公安备案配置
  const policeEnabled = computed<boolean>(() => {
    return effectiveThemeSettings.value.policeEnabled
  })

  const policeNumber = computed<string>(() => {
    return effectiveThemeSettings.value.policeNumber
  })

  const policeUrl = computed<string>(() => {
    return isValidThemeHttpUrl(effectiveThemeSettings.value.policeUrl)
      ? effectiveThemeSettings.value.policeUrl.trim()
      : ''
  })

  // CFSM 桌面背景在 body，移动端背景在 body::after。
  const injectedBodyBackground = ref(false)
  function refreshInjectedBackground() {
    if (typeof document === 'undefined')
      return
    injectedBodyBackground.value = [null, '::after'].some((pseudo) => {
      const image = getComputedStyle(document.body, pseudo).backgroundImage
      return image && image !== 'none'
    })
  }
  const debouncedRefreshInjectedBackground = useDebounceFn(refreshInjectedBackground, 150)
  useEventListener('resize', debouncedRefreshInjectedBackground)

  const backgroundType = computed<BackgroundType>(() => {
    return effectiveThemeSettings.value.backgroundType
  })

  const lightBackgroundUrl = computed<string>(() => {
    return effectiveThemeSettings.value.lightBackgroundUrl
  })

  const darkBackgroundUrl = computed<string>(() => {
    return effectiveThemeSettings.value.darkBackgroundUrl
  })

  const backgroundBlur = computed<number>(() => {
    return effectiveThemeSettings.value.backgroundBlur
  })

  const backgroundOverlay = computed<number>(() => {
    return effectiveThemeSettings.value.backgroundOverlay
  })

  // 校验存储的视图模式；仅在非法值时清除，不主动将服务端默认值写死到 localStorage
  watch(storedViewMode, (mode) => {
    if (mode !== null && !isValidViewMode(mode)) {
      storedViewMode.value = null
    }
  }, { immediate: true })

  // 使用 VueUse 的 usePreferredDark 检测系统主题偏好
  const prefersDark = usePreferredDark()

  // 校验存储的主题模式；非法值时清除，回退到默认主题模式
  watch(storedThemeMode, (mode) => {
    if (mode !== null && !isValidThemeMode(mode)) {
      storedThemeMode.value = null
    }
  }, { immediate: true })

  // 当前实际使用的主题模式：用户手动选择优先，未选择时使用服务端默认主题模式
  const themeMode = computed<ThemeMode>({
    get: () => {
      if (storedThemeMode.value !== null && isValidThemeMode(storedThemeMode.value)) {
        return storedThemeMode.value
      }
      return defaultThemeMode.value
    },
    set: (val) => {
      storedThemeMode.value = val
    },
  })

  // 计算当前是否为暗色模式
  const isDark = computed(() => {
    if (themeMode.value === 'auto') {
      return prefersDark.value
    }
    return themeMode.value === 'dark'
  })

  const resolvedThemeMode = computed<'light' | 'dark'>(() => isDark.value ? 'dark' : 'light')
  watch([resolvedThemeMode, publicSettings], async () => {
    // useDark also updates html in a post watcher; read styles after it finishes.
    await nextTick()
    refreshInjectedBackground()
  }, { flush: 'post', immediate: true })

  watch(isLoggedIn, (loggedIn) => {
    if (!loggedIn) {
      settingsOpen.value = false
      settingsDraft.value = null
    }
  })

  // 计算属性：当前主题模式下的背景 URL（草稿预览阶段同样过滤不安全或未输入完整的链接）
  const currentBackgroundUrl = computed<string>(() => {
    if (injectedBodyBackground.value || !effectiveThemeSettings.value.backgroundEnabled) {
      return ''
    }

    const safeLightUrl = isValidThemeMediaUrl(lightBackgroundUrl.value)
      ? lightBackgroundUrl.value.trim()
      : ''
    const safeDarkUrl = isValidThemeMediaUrl(darkBackgroundUrl.value)
      ? darkBackgroundUrl.value.trim()
      : ''

    if (resolvedThemeMode.value === 'dark') {
      return safeDarkUrl || safeLightUrl
    }
    return safeLightUrl || safeDarkUrl
  })
  const backgroundEnabled = computed(() => injectedBodyBackground.value || !!currentBackgroundUrl.value)

  function updateThemeMode(mode?: ThemeMode) {
    if (mode) {
      themeMode.value = isValidThemeMode(mode)
        ? mode
        : 'auto'
      return
    }

    const nextMode: Record<ThemeMode, ThemeMode> = {
      auto: 'light',
      light: 'dark',
      dark: 'auto',
    }

    const currentMode = isValidThemeMode(themeMode.value)
      ? themeMode.value
      : 'auto'
    themeMode.value = nextMode[currentMode]
  }

  function updateLoginState(loggedIn: boolean) {
    isLoggedIn.value = loggedIn
  }

  function openSettings() {
    if (!isLoggedIn.value || !publicSettings.value)
      return
    if (!settingsDraft.value)
      settingsDraft.value = extractEditableThemeSettings(serverThemeSettings.value)
    settingsOpen.value = true
  }

  function closeSettings(discard = true) {
    settingsOpen.value = false
    if (discard)
      settingsDraft.value = null
  }

  function updateSettingsDraft(patch: Partial<EditableThemeSettings>) {
    if (!isLoggedIn.value || !publicSettings.value)
      return
    const current = settingsDraft.value ?? extractEditableThemeSettings(serverThemeSettings.value)
    settingsDraft.value = {
      ...current,
      ...patch,
    }
  }

  function discardSettingsDraft() {
    settingsDraft.value = settingsOpen.value && isLoggedIn.value && publicSettings.value
      ? extractEditableThemeSettings(serverThemeSettings.value)
      : null
  }

  function resetSettingsDraftToDefaults() {
    if (!isLoggedIn.value || !publicSettings.value)
      return
    settingsDraft.value = extractEditableThemeSettings(DEFAULT_THEME_SETTINGS)
  }

  async function saveSettingsDraft(): Promise<ThemeSettings> {
    if (!isLoggedIn.value)
      throw new Error('请先登录站长账号')
    if (savingThemeSettings.value || !publicSettings.value)
      throw new Error('正在加载或保存设置，请稍后重试')
    const payload = settingsDraft.value
      ? { ...settingsDraft.value }
      : extractEditableThemeSettings(serverThemeSettings.value)
    savingThemeSettings.value = true
    try {
      return await enqueueThemeSave(async () => {
        if (!isLoggedIn.value)
          throw new Error('请先登录站长账号')
        if (!publicSettings.value)
          throw new Error('配置尚未加载完成，请稍后重试')
        const saved = await saveThemeSettings(payload)
        if (publicSettings.value) {
          publicSettings.value = {
            ...publicSettings.value,
            themeSettings: saved,
          }
        }
        if (settingsOpen.value && isLoggedIn.value) {
          const savedEditable = extractEditableThemeSettings(saved)
          const currentDraft = settingsDraft.value
          if (currentDraft) {
            const merged: EditableThemeSettings = { ...savedEditable }
            for (const key of THEME_SETTING_KEYS) {
              if (!isThemeSettingValueEqual(key, currentDraft[key], payload[key]))
                (merged as Record<EditableThemeSettingKey, unknown>)[key] = currentDraft[key]
            }
            settingsDraft.value = merged
          }
          else {
            settingsDraft.value = savedEditable
          }
        }
        else {
          settingsDraft.value = null
        }
        return saved
      })
    }
    finally {
      savingThemeSettings.value = false
    }
  }

  async function clearAllNodePingLines(): Promise<Record<string, string[]>> {
    if (!isLoggedIn.value)
      throw new Error('请先登录站长账号')
    if (savingThemeSettings.value || !publicSettings.value)
      throw new Error('正在加载或保存设置，请稍后重试')
    savingThemeSettings.value = true
    try {
      return await enqueueThemeSave(async () => {
        if (!isLoggedIn.value)
          throw new Error('请先登录站长账号')
        if (!publicSettings.value)
          throw new Error('配置尚未加载完成，请稍后重试')
        const cleared = await clearNodePingLines()
        if (publicSettings.value) {
          publicSettings.value = {
            ...publicSettings.value,
            themeSettings: {
              ...publicSettings.value.themeSettings,
              pingLinesByNode: cleared,
            },
          }
        }
        return cleared
      })
    }
    finally {
      savingThemeSettings.value = false
    }
  }

  function clearLocalVisitorOverrides() {
    storedThemeMode.value = null
    storedViewMode.value = null
  }

  function exportSettingsJson(): string {
    return JSON.stringify(extractEditableThemeSettings(effectiveThemeSettings.value), null, 2)
  }

  function importSettingsJson(raw: string): EditableThemeSettings {
    if (!isLoggedIn.value)
      throw new Error('请先登录站长账号')
    if (!publicSettings.value)
      throw new Error('配置尚未加载完成，请稍后重试')
    const imported = parseThemeSettingsImport(raw)
    settingsDraft.value = imported
    return imported
  }

  async function updateNodePingLines(uuid: string, index: number, key: string, available: string[]) {
    if (!isLoggedIn.value)
      throw new Error('请先登录站长账号')
    const slot = `${uuid}:${index}`
    if (savingPingLines.value.has(slot) || !publicSettings.value)
      throw new Error('正在加载或保存线路，请稍后重试')
    savingPingLines.value.add(slot)
    // Merge each queued edit into the latest selection without blocking other rows.
    const save = enqueueThemeSave(async () => {
      if (!isLoggedIn.value)
        throw new Error('请先登录站长账号')
      if (!publicSettings.value)
        throw new Error('配置尚未加载完成，请稍后重试')
      const nodesStore = useNodesStore()
      const activeUuids = nodesStore.hasFullNodeList && !nodesStore.pageLoading && !nodesStore.pageError
        ? nodesStore.nodes.map(node => node.uuid)
        : undefined
      const current = resolvePingLines(available, publicSettings.value.themeSettings.pingLinesByNode[uuid])
      const saved = await saveNodePingLines(uuid, switchPingLine(current, index, key), activeUuids)
      if (publicSettings.value)
        publicSettings.value.themeSettings.pingLinesByNode = saved
    })
    try {
      await save
    }
    finally {
      savingPingLines.value.delete(slot)
    }
  }

  return {
    loading,
    themeMode,
    isDark,
    resolvedThemeMode,
    lang,
    nodeSelectedGroup,
    nodeViewMode,
    defaultViewMode,
    defaultThemeMode,
    byteDecimals,
    alertEnabled,
    alertTitle,
    alertContent,
    earthViewMode,
    visitorInfoCardEnabled,
    visitorCountryCode,
    hideAdminEntryWhenLoggedOut,
    disablePageAnimation,
    offlineNodesLast,
    icpEnabled,
    icpNumber,
    icpUrl,
    policeEnabled,
    policeNumber,
    policeUrl,
    backgroundEnabled,
    injectedBodyBackground,
    backgroundType,
    lightBackgroundUrl,
    darkBackgroundUrl,
    currentBackgroundUrl,
    backgroundBlur,
    backgroundOverlay,
    isLoggedIn,
    savingPingLines,
    settingsOpen,
    settingsDraft,
    savingThemeSettings,
    effectiveThemeSettings,
    dirtySettingKeys,
    hasUnsavedSettings,
    hasLocalThemeOverride,
    hasLocalViewOverride,
    hasLocalOverrides,
    pingLineOverrideCount,
    openSettings,
    closeSettings,
    updateSettingsDraft,
    discardSettingsDraft,
    resetSettingsDraftToDefaults,
    saveSettingsDraft,
    clearAllNodePingLines,
    clearLocalVisitorOverrides,
    exportSettingsJson,
    importSettingsJson,
    updateNodePingLines,
    publicSettings,
    homeScrollPosition,
    updateThemeMode,
    updateLoginState,
  }
})

export { useAppStore }
