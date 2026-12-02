import type { SettingsSectionId, ThemeSettingFieldKey, ThemeSettingsFormValues } from './types'

export interface SettingsSectionMeta {
  id: SettingsSectionId
  label: string
  shortLabel: string
  description: string
  icon: string
  keys: readonly ThemeSettingFieldKey[]
}

export const SETTINGS_SECTIONS: readonly SettingsSectionMeta[] = [
  {
    id: 'appearance',
    label: '外观与显示',
    shortLabel: '外观',
    description: '默认主题、视图模式、首页顶部概览与交互细节',
    icon: 'tabler:palette',
    keys: [
      'defaultThemeMode',
      'defaultViewMode',
      'earthViewMode',
      'offlineNodesLast',
      'visitorInfoCardEnabled',
      'disablePageAnimation',
      'hideAdminEntryWhenLoggedOut',
    ],
  },
  {
    id: 'announcement',
    label: '首页公告',
    shortLabel: '公告',
    description: 'Markdown 公告横幅与实时渲染预览',
    icon: 'tabler:speakerphone',
    keys: [
      'alertEnabled',
      'alertTitle',
      'alertContent',
    ],
  },
  {
    id: 'background',
    label: '背景壁纸',
    shortLabel: '背景',
    description: '自定义图片或视频壁纸、模糊度与暗色遮罩',
    icon: 'tabler:photo',
    keys: [
      'backgroundEnabled',
      'backgroundType',
      'lightBackgroundUrl',
      'darkBackgroundUrl',
      'backgroundBlur',
      'backgroundOverlay',
    ],
  },
  {
    id: 'footer',
    label: '页脚与维护',
    shortLabel: '页脚',
    description: 'ICP / 公安备案信息与配置导入导出维护',
    icon: 'tabler:shield-check',
    keys: [
      'icpEnabled',
      'icpNumber',
      'icpUrl',
      'policeEnabled',
      'policeNumber',
      'policeUrl',
    ],
  },
] as const

export function getDirtySectionIds(
  draft: ThemeSettingsFormValues | null | undefined,
  saved: ThemeSettingsFormValues | null | undefined,
): SettingsSectionId[] {
  if (!draft || !saved)
    return []

  const dirty: SettingsSectionId[] = []
  for (const section of SETTINGS_SECTIONS) {
    if (section.keys.some(key => !Object.is(draft[key], saved[key])))
      dirty.push(section.id)
  }
  return dirty
}

export function getDirtyFieldCount(
  draft: ThemeSettingsFormValues | null | undefined,
  saved: ThemeSettingsFormValues | null | undefined,
): number {
  if (!draft || !saved)
    return 0

  let count = 0
  for (const section of SETTINGS_SECTIONS) {
    for (const key of section.keys) {
      if (!Object.is(draft[key], saved[key]))
        count++
    }
  }
  return count
}
