<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/stores/app'

interface Props {
  size?: number | string
  stroke?: number | string
  show?: boolean
  description?: string
  contentClass?: HTMLAttributes['class']
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  size: 24,
  stroke: 2,
  show: true,
})

const appStore = useAppStore()

function toSize(v: number | string) {
  return typeof v === 'number'
    ? `${v}px`
    : v
}
</script>

<template>
  <div :class="cn('relative', props.class)">
    <slot />
    <div
      v-if="show"
      :class="cn(
        'absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-card/60 backdrop-blur-sm',
        props.contentClass,
      )"
    >
      <span
        class="inline-block rounded-full border-solid"
        :class="!appStore.disablePageAnimation && 'animate-spin motion-reduce:animate-none'"
        :style="{
          width: toSize(size),
          height: toSize(size),
          borderWidth: toSize(stroke),
          borderColor: 'color-mix(in srgb, currentColor 18%, transparent)',
          borderTopColor: 'currentColor',
        }"
      />
      <span v-if="description || $slots.description" class="text-sm text-muted-foreground">
        <slot name="description">{{ description }}</slot>
      </span>
    </div>
  </div>
</template>
