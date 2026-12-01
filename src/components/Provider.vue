<script setup lang="ts">
import { useDark, useEventListener } from '@vueuse/core'
import { ConfigProvider } from 'reka-ui'
import { computed, onMounted, provide, ref, watch } from 'vue'
import { BackTop } from '@/components/ui/back-top'
import { useAppStore } from '@/stores/app'

const appStore = useAppStore()
// Stable gutters already reserve the space that dialogs would otherwise add as padding.
const compensateScrollbar = !CSS.supports('scrollbar-gutter', 'stable')

const isScrolled = ref(false)
provide('isScrolled', isScrolled)

function updateScrolledState() {
  isScrolled.value = window.scrollY > 1
}

useEventListener(window, 'scroll', updateScrolledState, { passive: true })
onMounted(updateScrolledState)

useDark({
  storageRef: computed(() => appStore.isDark ? 'dark' : 'light'),
  onChanged: (dark, defaultHandler) => {
    defaultHandler(dark ? 'dark' : 'light')
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  },
})

watch(
  () => appStore.backgroundEnabled,
  (enabled) => {
    const body = document.body
    if (enabled)
      body.style.setProperty('background-color', 'transparent', 'important')
    else
      body.style.removeProperty('background-color')
  },
  { immediate: true },
)
</script>

<template>
  <ConfigProvider :scroll-body="compensateScrollbar">
    <slot />
    <BackTop :visibility-height="320" />
  </ConfigProvider>
</template>
