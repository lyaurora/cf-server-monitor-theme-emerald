<script setup lang="ts">
import { usePreferredReducedMotion } from '@vueuse/core'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useBackgroundSurface } from '@/composables/useBackgroundSurface'
import { useAppStore } from '@/stores/app'

interface Props {
  visibilityHeight?: number
}

const props = withDefaults(defineProps<Props>(), {
  visibilityHeight: 320,
})

const emit = defineEmits<{
  scrolled: [boolean]
}>()

const appStore = useAppStore()
const { pickSurfaceClass } = useBackgroundSurface()
const reducedMotion = usePreferredReducedMotion()
const motionDisabled = computed(() => appStore.disablePageAnimation || reducedMotion.value === 'reduce')

const show = ref(false)

function handleScroll() {
  const scrolled = window.scrollY > props.visibilityHeight
  show.value = scrolled
  emit('scrolled', scrolled)
}

function scrollToTop() {
  window.scrollTo({
    top: 0,
    behavior: motionDisabled.value
      ? 'instant'
      : 'smooth',
  })
}

onMounted(() => {
  window.addEventListener('scroll', handleScroll, { passive: true })
  handleScroll()
})

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll)
})
</script>

<template>
  <Transition
    :css="!motionDisabled"
    enter-active-class="transition-all duration-200"
    enter-from-class="opacity-0 translate-y-2"
    enter-to-class="opacity-100 translate-y-0"
    leave-active-class="transition-all duration-200"
    leave-from-class="opacity-100 translate-y-0"
    leave-to-class="opacity-0 translate-y-2"
  >
    <button
      v-show="show"
      type="button"
      class="fixed bottom-[max(3.5rem,calc(env(safe-area-inset-bottom)+3rem))] right-4 z-20 flex size-10 items-center justify-center rounded-full border text-foreground shadow-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:bottom-8 sm:right-6"
      :class="pickSurfaceClass('bg-background/90 border-border', 'bg-background/75 border-border/50 backdrop-blur-md')"
      aria-label="返回顶部"
      @click="scrollToTop"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M12 19V5M5 12l7-7 7 7" />
      </svg>
    </button>
  </Transition>
</template>
