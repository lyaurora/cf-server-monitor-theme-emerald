<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed, defineAsyncComponent, inject, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { DataTooltip } from '@/components/ui/data-tooltip'
import { useAppStore } from '@/stores/app'
import { buildAdminUrl, getApiAssetUrl } from '@/utils/api'
import { message } from '@/utils/message'

interface HeaderActionButton {
  title: string
  icon: string
  action: 'toggleTheme' | 'openThemeSettings' | 'jumpToSetting'
  testId?: string
}

const appStore = useAppStore()
const isScrolled = inject<ReturnType<typeof ref<boolean>>>('isScrolled', ref(false))

const siteFavicon = ref(getApiAssetUrl('favicon.ico'))
const hasOpenedSettings = ref(false)

const ThemeSettingsPanel = defineAsyncComponent({
  loader: () => import('@/components/ThemeSettingsPanel.vue'),
  onError(_error, _retry, fail) {
    hasOpenedSettings.value = false
    appStore.closeSettings(true)
    message.error('主题设置面板加载失败，请检查网络后重试')
    fail()
  },
})

watch(
  () => appStore.settingsOpen,
  (open) => {
    if (open)
      hasOpenedSettings.value = true
  },
  { immediate: true },
)

const actionButtons = computed<HeaderActionButton[]>(() => {
  const buttons: HeaderActionButton[] = [
    {
      title: appStore.themeMode === 'auto'
        ? '自动主题'
        : appStore.themeMode === 'light'
          ? '浅色主题'
          : '深色主题',
      icon: appStore.themeMode === 'auto'
        ? 'icon-park-outline:dark-mode'
        : appStore.themeMode === 'light'
          ? 'icon-park-outline:sun-one'
          : 'icon-park-outline:moon',
      action: 'toggleTheme',
    },
  ]

  if (appStore.isLoggedIn) {
    buttons.push({
      title: '主题设置',
      icon: 'tabler:adjustments-horizontal',
      action: 'openThemeSettings',
      testId: 'theme-settings-trigger',
    })
  }

  if (appStore.isLoggedIn || !appStore.hideAdminEntryWhenLoggedOut) {
    buttons.push({
      title: '后台管理',
      icon: 'icon-park-outline:setting',
      action: 'jumpToSetting',
    })
  }
  return buttons
})

function handleButtonClick(action: HeaderActionButton['action']) {
  switch (action) {
    case 'toggleTheme':
      appStore.updateThemeMode()
      break
    case 'openThemeSettings':
      if (appStore.settingsOpen) {
        if (!appStore.hasUnsavedSettings && !appStore.savingThemeSettings)
          appStore.closeSettings(true)
        break
      }
      if (!appStore.publicSettings)
        break
      hasOpenedSettings.value = true
      appStore.openSettings()
      break
    case 'jumpToSetting':
      location.href = buildAdminUrl()
      break
  }
}

const initialTitle = typeof document !== 'undefined'
  ? document.title.trim()
  : ''
const sitename = computed(() => appStore.publicSettings?.sitename || initialTitle || 'CF Server Monitor')
</script>

<template>
  <header
    class="sticky top-0 z-10 border-b bg-origin-border bg-no-repeat"
    :class="[
      !appStore.disablePageAnimation && 'transition-colors duration-200 motion-reduce:transition-none',
      isScrolled
        ? 'bg-background/25 border-border/20 backdrop-blur-xl'
        : appStore.backgroundEnabled
          ? 'border-transparent bg-linear-to-b from-background/72 via-background/34 via-55% to-transparent dark:from-background/40 dark:via-background/15'
          : 'bg-transparent border-transparent',
    ]"
  >
    <div class="px-4 flex-between h-14 max-w-[1280px] mx-auto">
      <RouterLink to="/" class="flex min-w-0 items-center gap-3 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="返回首页">
        <Avatar class="size-8 rounded-none">
          <AvatarImage :src="siteFavicon" :alt="sitename" class="rounded-none" />
          <AvatarFallback>{{ sitename.slice(0, 1) }}</AvatarFallback>
        </Avatar>
        <h1 class="m-0 truncate text-lg font-semibold">
          {{ sitename }}
        </h1>
      </RouterLink>
      <div class="flex items-center gap-2">
        <DataTooltip v-for="button in actionButtons" :key="button.action" :content="button.title" placement="bottom" touch-behavior="passthrough" content-class="right-0 left-auto translate-x-0 whitespace-nowrap text-[11px] px-2">
          <Button
            variant="ghost"
            size="icon-sm"
            :data-testid="button.testId"
            :aria-label="button.title"
            :aria-expanded="button.action === 'openThemeSettings' ? appStore.settingsOpen : undefined"
            :class="button.action === 'openThemeSettings' && appStore.settingsOpen ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : ''"
            @click="handleButtonClick(button.action)"
          >
            <Icon :icon="button.icon" :width="18" :height="18" />
          </Button>
        </DataTooltip>
      </div>
    </div>
  </header>
  <ThemeSettingsPanel v-if="appStore.isLoggedIn && hasOpenedSettings" />
</template>
