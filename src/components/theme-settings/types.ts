export type SettingsSectionId = 'appearance' | 'announcement' | 'background' | 'footer'

export interface ThemeSettingsFormValues {
  defaultThemeMode: 'auto' | 'light' | 'dark'
  defaultViewMode: 'card' | 'list'
  earthViewMode: 'earth' | 'earth-stop' | 'maps' | 'cards' | 'hide'
  visitorInfoCardEnabled: boolean
  hideAdminEntryWhenLoggedOut: boolean
  disablePageAnimation: boolean
  offlineNodesLast: boolean
  alertEnabled: boolean
  alertTitle: string
  alertContent: string
  backgroundEnabled: boolean
  backgroundType: 'image' | 'video'
  lightBackgroundUrl: string
  darkBackgroundUrl: string
  backgroundBlur: number
  backgroundOverlay: number
  icpEnabled: boolean
  icpNumber: string
  icpUrl: string
  policeEnabled: boolean
  policeNumber: string
  policeUrl: string
}

export type ThemeSettingFieldKey = keyof ThemeSettingsFormValues
